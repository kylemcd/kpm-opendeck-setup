'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {navigate,reading,media,restoreWindows,mover}=require('./racing-desk/desk.cjs');
const {led,createFaders}=require('./racing-desk/faders.cjs');

test('rotation wraps from a child in both directions, including negative multi-tick turns',()=>{
  const params={dialPages:['','audio','programs'],parents:{child:'audio'}};
  assert.equal(navigate(params,'child',1),'programs');
  assert.equal(navigate(params,'child',-1),'');
  assert.equal(navigate(params,'',-7),'programs');
});
test('a temporary readout wins over a matching, unexpired album-art lease',()=>{
  const files={'masterhub-now-playing-lease.json':{active:true,id:2,expiresAt:5000},
    'masterhub-now-playing.json':{id:2,image:'album'},'masterhub-dial-osd.json':{expiresAt:1000,image:'level'}};
  const read=k=>files[k];
  assert.equal(media(read,500),'level');
  assert.equal(media(read,1200),'album');
  assert.equal(media(read,5100),undefined);
  files['masterhub-now-playing.json'].id=3;
  assert.equal(media(read,1200),undefined);
});
test('Sim Kit readouts keep tenths, integer percentages and missing simulator messages',()=>{
  const svg=data=>Buffer.from(reading(data).split(',')[1],'base64').toString();
  const control='iracing.ffb-increase';
  assert.match(svg({control,text:'12,7 Nm'}),/>12.7</);
  assert.match(svg({control,text:'12'}),/>12.0</);
  assert.match(svg({control,text:''}),/>NO SIM</);
  assert.match(svg({level:0.405}),/>41%</);
});
test('Windows Mover receives all three saved positions in queue order',()=>{
  const calls=[],delays=[];
  const steps=[0,200,200].map((delay,i)=>({action:mover,delay,params:{i}}));
  const schedule=(fn,t)=>{delays.push(t);fn();};
  restoreWindows(steps,m=>calls.push(m.params.i),schedule);
  assert.deepEqual(calls,[0,1,2]);
  assert.deepEqual(delays,[0,200,400]);
  restoreWindows([{action:'core.run',delay:0}],()=>assert.fail(),schedule);
});
test('microphone holds for 400ms, dims while muted, other channels stay bright',()=>{
  const i={},t={name:'Microphone'},rgb=[100,0,0];
  assert.equal(led(i,t,rgb,0,100),'#660000');
  assert.equal(led(i,t,rgb,.02,100),'#ff0000');
  assert.equal(led(i,t,rgb,0,499),'#ff0000');
  assert.equal(led(i,t,rgb,0,500),'#660000');
  assert.equal(led(i,{...t,isMuted:true},rgb,1,510),'#660000');
  assert.equal(led(i,{name:'Game'},rgb,0,520),'#ff0000');
});
test('absolute positions coalesce in flight, snap to endpoints and stop on profile exit',async()=>{
  const writes=[],lights=[],osd=[];
  const a={read:async()=>({}),target:(_,settings)=>settings,rgb:()=>[10,20,0],
    meters:{syncWaveLinkMeters:async()=>{},readWaveLinkMeter:()=>0},
    write:async(t,v)=>writes.push([t.mixId,v]),osd:(_,n)=>osd.push(n)};
  const f=createFaders({adapter:a,send:m=>lights.push(m.color)});
  const msg=(event,value)=>f.handle({event,value,context:'faders.2',settings:{mixId:'music'}});
  await msg('willAppear');
  const first=msg('slide',1);
  msg('slide',45);msg('slide',99);
  await first;
  await msg('slide',52);
  await msg('willDisappear');
  await msg('slide',67);
  assert.deepEqual(writes,[['music',0],['music',1],['music',.52]]);
  assert.deepEqual(osd,[100,52]);
  assert.deepEqual(lights,['#80ff00',null]);
});

test('a physical position writes only its selected mix through the Wave Link protocol',async()=>{
  const {resolveWaveLinkTarget,writeWaveLinkTarget}=require('../opendeck-wave-link/wave-link-controls.cjs');
  const calls=[];
  const connection={callWaveLink:async(name,body)=>calls.push({name,body})};
  const route={targetId:'voice',mixId:'stream'};
  const state={channels:[{id:'voice',name:'Microphone',mixes:[{id:'stream'},{id:'monitor'}]}],
    mixes:[{id:'stream',name:'Stream'},{id:'monitor',name:'Monitor'}]};
  const adapter={
    read:async()=>state,meters:{syncWaveLinkMeters:async()=>{},readWaveLinkMeter:()=>0},
    target:(s,settings)=>resolveWaveLinkTarget(s,'channel',settings),rgb:()=>[0,255,0],
    write:(target,level)=>writeWaveLinkTarget(connection,'channel',target,{level}),osd:()=>{}
  };
  const {handle}=createFaders({adapter,send:()=>{}});
  await handle({event:'willAppear',context:'faders.0',settings:route});
  await handle({event:'slide',context:'faders.0',value:63});
  assert.deepEqual(calls,[{name:'setChannel',body:{id:'voice',mixes:[{id:'stream',level:.64}]}}]);
});

test('AMPDeck leaves screenless knobs to Racing Desk and keeps real strip feedback',()=>{
  const adapt=require('./ampdeck-knob.cjs');
  const source='// createMasterhubMusicFeedback\nfunction setFeedback(context, payload) { return payload; }';
  const guarded=adapt(source);
  assert.equal(adapt(guarded),guarded);
  const feedback=Function(guarded+';return setFeedback')();
  assert.equal(feedback('knobs.1','overlay'),undefined);
  assert.equal(feedback('dial','overlay'),'overlay');
  assert.throws(()=>adapt('unexpected plugin'));
});

test('every fader position gives an even mixer level and a matching readout',async()=>{
  let audio,display;
  const adapter={read:async()=>({}),target:()=>({}),rgb:()=>[1,2,3],
    meters:{syncWaveLinkMeters:async()=>{},readWaveLinkMeter:()=>0},
    write:async(_,value)=>{audio=value;},osd:(_,value)=>{display=value;}};
  const {handle}=createFaders({adapter,send:()=>{}});
  for(let i=0;i<5;i++){
    const context='faders.'+i;
    await handle({event:'willAppear',context,settings:{}});
    const steps=new Set();
    for(let value=0;value<=100;value++){
      await handle({event:'slide',context,value});
      assert.equal(display%2,0);
      assert.ok(Math.abs(display-value)<=1);
      assert.equal(audio,display/100);
      if(value<=1) assert.equal(display,0);
      if(value>=99) assert.equal(display,100);
      steps.add(display);
    }
    assert.equal(steps.size,51);
  }
});
