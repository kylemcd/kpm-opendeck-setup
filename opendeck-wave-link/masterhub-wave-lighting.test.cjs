'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {Resvg}=require('@resvg/resvg-js');
const {getWaveLinkColor}=require('./wave-link-colors.cjs');
const {getMasterhubWaveLight,MasterhubWaveLighting}=require('./masterhub-wave-lighting.cjs');
const {once}=require('node:events');
const net=require('node:net');
const mqttPacket=require('mqtt-packet');
const {MasterhubAbsoluteFaders}=require('./masterhub-absolute-faders.cjs');
const icon=new Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="#ff3c4e"/><rect x="12" y="12" width="8" height="8" fill="black"/></svg>',{font:{loadSystemFonts:false}}).render().asPng().toString('base64');
const state={channels:[{id:'game',name:'Game',image:{imgData:icon},mixes:[{id:'personal',level:.3,isMuted:false}]}],mixes:[{id:'personal',name:'Personal'}]};
const instance={controller:'Encoder',context:'mh-0200-test.Wave Link.Encoder.2.0',action:'com.kylemcd.wavelink.channel',settings:{targetId:'game',mixId:'personal'}};

test('hardware MQTT position reaches the assigned fader and ignores LED state and malformed values',async t=>{
  const writes=[];const faders=new MasterhubAbsoluteFaders(async(i,p)=>writes.push(p));faders.register(instance);
  const lighting=new MasterhubWaveLighting({port:0,prefix:'test-wave',absoluteFaders:true},message=>{throw Error(message);},(...args)=>faders.position(...args));
  await lighting.startMasterhubLighting();
  const socket=net.connect(lighting.server.address().port,'127.0.0.1'),parser=mqttPacket.parser();socket.on('data',bytes=>parser.parse(bytes));
  t.after(async()=>{socket.destroy();lighting.server.close();await lighting.broker.close();});
  await once(socket,'connect');socket.write(mqttPacket.generate({cmd:'connect',protocolId:'MQTT',protocolVersion:4,clean:true,clientId:'faders-test',keepalive:10}));await once(parser,'packet');
  const publish=(topic,payload)=>socket.write(mqttPacket.generate({cmd:'publish',topic,payload,qos:0,retain:false}));
  publish('test-wave/mh-0200-test/2/position','37');
  const deadline=Date.now()+1500;while(!writes.length){if(Date.now()>deadline)throw Error('Position not delivered');await new Promise(r=>setTimeout(r,5));}
  publish('test-wave/mh-0200-test/2/state','{"state":"ON"}');
  for(const value of ['', ' ', '101', '-1', 'NaN'])publish('test-wave/mh-0200-test/2/position',value);
  publish('test-wave/mh-0202-test/2/position','66');publish('test-wave/mh-0200-test/2/position','1');
  while(writes.length<2){if(Date.now()>deadline)throw Error('Bottom position not delivered');await new Promise(r=>setTimeout(r,5));}
  await faders.idle();assert.deepEqual(writes,[37,0]);
});

test('MasterHUB lighting retains the channel hue and follows sound rather than the volume setting',()=>{
  assert.deepEqual(getWaveLinkColor(state.channels[0]),[255,60,78]);
  const silent=getMasterhubWaveLight(instance,state,()=>0),loud=getMasterhubWaveLight(instance,state,()=>.81);
  assert.equal(silent.key,'mh-0200-test/2');assert.equal(silent.payload.brightness,26);
  assert.equal(loud.payload.brightness,232);assert.deepEqual(loud.payload.color,{r:255,g:60,b:78});
  const changed=structuredClone(state);changed.channels[0].mixes[0].level=1;
  assert.equal(getMasterhubWaveLight(instance,changed,()=>.81).payload.brightness,232);
  changed.channels[0].mixes[0].isMuted=true;
  assert.equal(getMasterhubWaveLight(instance,changed,()=>1).payload.brightness,26);
  assert.equal(getMasterhubWaveLight({...instance,context:'sd-device.Profile.Encoder.0.0'},state,()=>1),null);
});

test('the loopback broker delivers real RGB and brightness commands to a subscribed MasterHUB client',async t=>{
  const lighting=new MasterhubWaveLighting({port:0,prefix:'test-wave',fixedLights:{'mh-0202-test/1':[0,220,90],'mh-0202-test/2':[255,215,0]}},message=>{throw Error(message);});
  await lighting.startMasterhubLighting();lighting.statusAt=Date.now();
  const socket=net.connect(lighting.server.address().port,'127.0.0.1');
  t.after(async()=>{socket.destroy();lighting.server.close();await lighting.broker.close();});
  const parser=mqttPacket.parser();socket.on('data',bytes=>parser.parse(bytes));
  await once(socket,'connect');
  const packets=[];parser.on('packet',packet=>packets.push(packet));
  socket.write(mqttPacket.generate({cmd:'connect',protocolId:'MQTT',protocolVersion:4,clean:true,clientId:'masterhub-test',keepalive:10}));
  await once(parser,'packet');
  socket.write(mqttPacket.generate({cmd:'subscribe',messageId:1,qos:1,subscriptions:[{topic:'test-wave/+/+/set',qos:0}]}));
  await once(parser,'packet');
  lighting.updateMasterhubLighting(new Map([['control',instance]]),state,()=>.81);
  const deadline=Date.now()+1500;
  while(packets.filter(packet=>packet.cmd==='publish').length<3){if(Date.now()>deadline)throw Error('No RGB lighting command delivered');await new Promise(resolve=>setTimeout(resolve,5));}
  const message=packets.find(packet=>packet.cmd==='publish');
  assert.equal(message.topic,'test-wave/mh-0200-test/2/set');
  assert.deepEqual(JSON.parse(message.payload.toString()),{state:'ON',color:{r:255,g:60,b:78},brightness:232,effect:'Solid'});
  assert.equal(lighting.server.address().address,'127.0.0.1');
  const fixed=packets.filter(packet=>packet.cmd==='publish'&&packet.topic.includes('mh-0202-test'));
  assert.deepEqual(fixed.map(packet=>[packet.topic,JSON.parse(packet.payload.toString()).color]),[
    ['test-wave/mh-0202-test/1/set',{r:0,g:220,b:90}],
    ['test-wave/mh-0202-test/2/set',{r:255,g:215,b:0}]
  ]);
  packets.length=0;
  lighting.updateMasterhubLighting(new Map(),null,()=>0);
  // Losing audio removes the old meter light, but must not extinguish either control knob.
  while(!packets.some(packet=>packet.cmd==='publish')){if(Date.now()>deadline)throw Error('No stale light cleanup delivered');await new Promise(resolve=>setTimeout(resolve,5));}
  assert.ok(packets.filter(packet=>packet.cmd==='publish').every(packet=>packet.topic==='test-wave/mh-0200-test/2/set'));
});
