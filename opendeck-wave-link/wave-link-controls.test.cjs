'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const {spawn}=require('node:child_process');
const path=require('node:path');
const { WebSocketServer } = require('ws');
const { WaveLinkConnection } = require('./wave-link-client.cjs');
const { WaveLinkControls,normalizeWaveLinkSettings } = require('./wave-link-controls.cjs');
const {WaveLinkMeters}=require('./wave-link-meters.cjs');
const {resolveWaveLinkTarget}=require('./wave-link-controls.cjs');

async function createWaveLinkFixture(t) {
  const subscriptions=[];
  const state = {
    channels: [{id:'game',name:'Game',level:1,isMuted:false,mixes:[{id:'personal',level:0.5,isMuted:false},{id:'stream',level:0.3,isMuted:false}],apps:[],effects:[]}],
    mixes: [{id:'personal',name:'Personal Mix',level:0.92,isMuted:false},{id:'stream',name:'Stream Mix',level:0.98,isMuted:false}],
    outputDevices: [
      {id:'deviceA',name:'Optical',outputs:[{id:'outputA',name:'Optical',level:0.8,isMuted:false,mixId:'personal'}]},
      {id:'deviceB',name:'Speakers',outputs:[{id:'outputB',name:'Speakers',level:0.6,isMuted:false,mixId:''}]},
      {id:'deviceC',name:'Broadcast',outputs:[{id:'outputC',name:'Broadcast',level:1,isMuted:false,mixId:'stream'}]},
    ],
    mainOutput: {outputDeviceId:'deviceA',outputId:'outputA'},
    inputDevices: [{id:'micDevice',name:'Mic',inputs:[{id:'mic',name:'Mic',gain:{value:0.7,min:0,max:1},isMuted:false}]}],
  };
  const server = new WebSocketServer({host:'127.0.0.1',port:0});
  await once(server,'listening');
  server.on('connection', socket => socket.on('message', async bytes => {
    const request = JSON.parse(bytes.toString()); const p=request.params; let result={};
    try {
      switch(request.method) {
        case 'getApplicationInfo': result={appID:'EWL',interfaceRevision:3,version:'3.5.0'};break;
        case 'getChannels': result={channels:state.channels};break;
        case 'getMixes': result={mixes:state.mixes};break;
        case 'getOutputDevices': result={outputDevices:state.outputDevices,mainOutput:state.mainOutput};break;
        case 'getInputDevices': result={inputDevices:state.inputDevices};break;
        case 'setSubscription':subscriptions.push(p.levelMeterChanged);result=p;break;
        case 'setChannel': {
          const channel=state.channels.find(item=>item.id===p.id);
          if(!p.mixes){const {id,...values}=p;assert.ok(Object.keys(values).every(key=>['level','isMuted'].includes(key)));Object.assign(channel,values);break;}
          assert.deepEqual(Object.keys(p).sort(),['id','mixes']);
          for(const change of p.mixes){
            const entry=channel.mixes.find(item=>item.id===change.id);
            assert.ok(entry,'request must use id to address an existing channel mix');
            const {id,...values}=change;Object.assign(entry,values);
          }break;
        }
        case 'setMix': { const {id,...values}=p; Object.assign(state.mixes.find(item=>item.id===id),values);break; }
        case 'setInputDevice': Object.assign(state.inputDevices[0].inputs[0],p.inputs[0]);break;
        case 'setOutputDevice': {
          if(p.outputDevice){const device=state.outputDevices.find(item=>item.id===p.outputDevice.id);
            for(const change of p.outputDevice.outputs)Object.assign(device.outputs.find(item=>item.id===change.id),change);}
          if(p.mainOutput)state.mainOutput=p.mainOutput;break;
        }
        default: throw new Error('Unexpected Wave Link RPC '+request.method);
      }
      socket.send(JSON.stringify({jsonrpc:'2.0',id:request.id,result}));
    }catch(error){socket.send(JSON.stringify({jsonrpc:'2.0',id:request.id,error:{code:-32602,message:error.message}}));}
  }));
  const connection=new WaveLinkConnection(server.address().port);
  t.after(()=>{connection.closeWaveLink();for(const client of server.clients)client.terminate();server.close();});
  const controls=new WaveLinkControls(connection);
  return {state,controls,connection,subscriptions};
}
test('channel volume and mute affect the selected mix without touching stream audio',async t=>{
  const {state,controls}=await createWaveLinkFixture(t);
  const settings={targetId:'game',mixId:'personal',step:2};
  await controls.performWaveLinkAction('channel',settings,{kind:'adjust',ticks:2});
  assert.equal(state.channels[0].mixes[0].level,0.54);
  assert.equal(state.channels[0].mixes[1].level,0.3);
  await controls.performWaveLinkAction('channel',settings,{kind:'toggle'});
  assert.equal(state.channels[0].mixes[0].isMuted,true);
  assert.equal(state.channels[0].mixes[1].isMuted,false);
});

test('imported All mixes controls adjust the global channel while preserving per-mix gains',async t=>{
  const {state,controls}=await createWaveLinkFixture(t);
  await controls.performWaveLinkAction('channel',{targetId:'game',mixId:'all',step:5},{kind:'adjust',ticks:-1});
  assert.equal(state.channels[0].level,0.95);
  assert.equal(state.channels[0].mixes[0].level,0.5);
  assert.equal(state.channels[0].mixes[1].level,0.3);
  await controls.performWaveLinkAction('channel',{targetId:'game',mixId:'all'},{kind:'toggle'});
  assert.equal(state.channels[0].isMuted,true);
  assert.equal(state.channels[0].mixes[0].isMuted,false);
});
test('fast dial movements accumulate from the newest level and clamp to valid volumes',async t=>{
  const {state,controls}=await createWaveLinkFixture(t);
  const settings={targetId:'game',mixId:'personal',step:2};
  await Promise.all([1,1,-1].map(ticks=>controls.performWaveLinkAction('channel',settings,{kind:'adjust',ticks})));
  assert.equal(state.channels[0].mixes[0].level,0.52);
  await controls.performWaveLinkAction('channel',settings,{kind:'adjust',ticks:100});
  assert.equal(state.channels[0].mixes[0].level,1);
  await controls.performWaveLinkAction('channel',settings,{kind:'adjust',ticks:-100});
  assert.equal(state.channels[0].mixes[0].level,0);
});
test('output switching moves only the selected mix and preserves output volumes and other mixes',async t=>{
  const {state,controls}=await createWaveLinkFixture(t);
  const settings={mixId:'personal',outputIds:['outputA','outputB'],exclusive:true};
  await controls.performWaveLinkAction('switchoutput',settings,{kind:'toggle'});
  assert.deepEqual(state.mainOutput,{outputDeviceId:'deviceB',outputId:'outputB'});
  assert.equal(state.outputDevices[0].outputs[0].mixId,'');
  assert.equal(state.outputDevices[1].outputs[0].mixId,'personal');
  assert.equal(state.outputDevices[1].outputs[0].level,0.6);
  assert.equal(state.outputDevices[2].outputs[0].mixId,'stream');
  await controls.performWaveLinkAction('switchoutput',settings,{kind:'toggle'});
  assert.equal(state.mainOutput.outputId,'outputA');
});
test('mix volume, output mute, and input gain use their separate Wave Link endpoints',async t=>{
  const {state,controls}=await createWaveLinkFixture(t);
  await controls.performWaveLinkAction('mix',{targetId:'stream'},{kind:'set',percent:47});
  assert.equal(state.mixes[1].level,0.47);
  assert.equal(state.mixes[0].level,0.92);
  await controls.performWaveLinkAction('output',{targetId:'deviceB',subId:'outputB'},{kind:'toggle'});
  assert.equal(state.outputDevices[1].outputs[0].isMuted,true);
  await controls.performWaveLinkAction('input',{targetId:'micDevice',subId:'mic'},{kind:'set',percent:35});
  assert.equal(state.inputDevices[0].inputs[0].gain.value,0.35);
});
test('removed channels fail without changing a different channel or creating a mix route',async t=>{
  const {state,controls}=await createWaveLinkFixture(t);
  await assert.rejects(controls.performWaveLinkAction('channel',{targetId:'missing',mixId:'personal'},{kind:'toggle'}),/choose a channel/);
  await assert.rejects(controls.performWaveLinkAction('channel',{targetId:'game',mixId:'missing'},{kind:'toggle'}),/not routed/);
  assert.equal(state.channels[0].mixes.length,2);
  assert.equal(state.channels[0].mixes[0].isMuted,false);
});

test('main output controls follow the newly selected output rather than the old device',async t=>{
  const {state,controls}=await createWaveLinkFixture(t);
  await controls.performWaveLinkAction('switchoutput',{mixId:'personal',outputIds:['outputA','outputB']},{kind:'toggle'});
  await controls.performWaveLinkAction('output',{subId:'__main__',step:2},{kind:'adjust',ticks:-1});
  assert.equal(state.outputDevices[1].outputs[0].level,0.58);
  assert.equal(state.outputDevices[0].outputs[0].level,0.8);
});

test('official inspector settings override legacy operations and retain the direction and percentage',async t=>{
  const {state,controls}=await createWaveLinkFixture(t);
  const base={targetId:'game',mixId:'personal',buttonOperation:'up',step:2};
  const down=normalizeWaveLinkSettings({...base,actionSubtype:'Adjust',adjustValue:-3});
  await controls.performWaveLinkAction('channel',down,{kind:'adjust',ticks:down.buttonOperation==='down'?-1:1});
  assert.equal(state.channels[0].mixes[0].level,0.47);
  const set=normalizeWaveLinkSettings({...base,actionSubtype:'Set',setValue:24});
  await controls.performWaveLinkAction('channel',set,{kind:set.buttonOperation,percent:set.percent});
  assert.equal(state.channels[0].mixes[0].level,0.24);
});

test('OpenDeck key and dial events change the configured channel, including vertical fader direction',async t=>{
  const {state,connection}=await createWaveLinkFixture(t);
  const host=new WebSocketServer({host:'127.0.0.1',port:0});await once(host,'listening');
  let stderr='';
  const child=spawn(process.execPath,[path.join(__dirname,'plugin.cjs'),'-port',String(host.address().port),'-pluginUUID','com.kylemcd.wavelink.sdPlugin','-registerEvent','registerPlugin'],
    {env:{...process.env,WAVELINK_PORT:String(connection.portOverride)},windowsHide:true,stdio:['ignore','ignore','pipe']});
  child.stderr.on('data',chunk=>{stderr+=chunk;});
  t.after(()=>{child.kill();for(const client of host.clients)client.terminate();host.close();});
  const [socket]=await once(host,'connection');
  await once(socket,'message');
  const message=(event,settings,controller='Keypad',context='test.profile.'+controller+'.0.0',ticks=3)=>socket.send(JSON.stringify({event,action:'com.kylemcd.wavelink.channel',context,payload:{controller,settings,...(event==='dialRotate'?{ticks}:{})}}));
  const settings={targetId:'game',mixId:'personal',actionSubtype:'Adjust',adjustValue:2,actionStyle:'SliderVertical',faderPart:'first'};
  message('willAppear',settings);message('keyDown',settings);
  async function waitForLevel(expected){
    const deadline=Date.now()+2500;
    while(Math.abs(state.channels[0].mixes[0].level-expected)>0.00001){
      if(Date.now()>deadline)throw Error(`Expected volume ${expected}, got ${state.channels[0].mixes[0].level}. ${stderr}`);
      await new Promise(resolve=>setTimeout(resolve,10));
    }
  }
  await waitForLevel(0.52); // Top half raises the volume.
  message('didReceiveSettings',{...settings,faderPart:'second'});message('keyDown',settings);
  await waitForLevel(0.50); // Bottom half lowers it.
  message('willAppear',{targetId:'game',mixId:'personal',step:1},'Encoder');
  message('dialRotate',{},'Encoder');
  await waitForLevel(0.53); // A three-tick fader/knob event adds three percentage points.
  const faderContext='mh-0200-fixture.Wave Link.Encoder.0.0';
  message('willAppear',{targetId:'game',mixId:'personal',step:1},'Encoder',faderContext);
  message('dialRotate',{},'Encoder',faderContext,-52);
  await waitForLevel(0); // The physical fader's final one-percent residue must become silence.
  message('dialRotate',{},'Encoder',faderContext,1);
  await waitForLevel(0.01); // Upward motion can still leave zero without a sticky dead zone.
  assert.equal(state.channels[0].mixes[1].level,0.3);
});

test('channel meters omit a mix sub-ID and use the actual left/right audio peaks',async t=>{
  const {connection,state,subscriptions}=await createWaveLinkFixture(t);
  const meters=new WaveLinkMeters(connection,()=>{});
  await connection.readWaveLinkState();
  const settings={targetId:'game',mixId:'personal',actionStyle:'SliderAndLevelmeterHorizontal'};
  await meters.syncWaveLinkMeters(new Map([['key',{action:'com.kylemcd.wavelink.channel',settings}]]),state);
  assert.deepEqual(subscriptions,[{type:'channel',id:'game',isEnabled:true}]);
  connection.emit('notification',{method:'levelMeterChanged',params:{channels:[{id:'game',levelLeftPercentage:0.42,levelRightPercentage:0.73}]}});
  assert.equal(meters.readWaveLinkMeter('channel',resolveWaveLinkTarget(state,'channel',settings)),0.73);
  await meters.syncWaveLinkMeters(new Map(),state);
  assert.deepEqual(subscriptions[1],{type:'channel',id:'game',isEnabled:false});
});
