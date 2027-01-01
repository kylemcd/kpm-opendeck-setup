'use strict';
const path=require('node:path');
function led(instance,target,rgb,level,now) {
  const mic=target.channelId?.startsWith('{0.0.1.') || /^microphone$/i.test(target.name);
  if(mic && !target.isMuted && level>=0.02) instance.until=now+400;
  const gain=mic && (target.isMuted || !(instance.until>now)) ? .4 : 1;
  return '#'+rgb.map(x=>Math.round(255*gain*x/Math.max(...rgb,1)).toString(16).padStart(2,'0')).join('');
}
function createFaders({test,root,trace,send,adapter}) {
  const active=new Map();
  let wave=adapter, polling=false, snapshot, refreshed=0;
  function light(instance,color) {
    if(instance.color===color) return;
    instance.color=color;
    send({event:'setLed',context:instance.context,color});
  }
  async function poll() {
    if(polling || !active.size || test) return;
    polling=true;
    try {
      wave ||= connect(root);
      // Meter notifications update independently. Reuse routing between refreshes.
      if(!snapshot || Date.now()-refreshed>=1500) {
        snapshot=await wave.read();
        refreshed=Date.now();
        await wave.meters.syncWaveLinkMeters(active,snapshot);
      }
      const state=snapshot;
      for(const item of active.values()) {
        try {
          const target=wave.target(state,item.settings);
          light(item,led(item,target,wave.rgb(target),wave.meters.readWaveLinkMeter('channel',target),Date.now()));
        } catch { light(item,null); }
      }
    } catch { snapshot=null; for(const item of active.values()) light(item,null); }
    finally {polling=false;}
  }
  async function drain(item) {
    if(item.busy) return;
    item.busy=true;
    try {
      while(active.get(item.context)===item && item.next!==undefined) {
        const percent=item.next;
        delete item.next;
        if(test) {trace('slide',{context:item.context,percent});continue;}
        try {
          wave ||= connect(root);
          const target=wave.target(await wave.read(),item.settings);
          if(active.get(item.context)!==item) return;
          await wave.write(target,percent/100);
          refreshed=0;
          if(item.next===undefined && active.get(item.context)===item) wave.osd(target,percent);
        } catch(e) {console.error('Wave Link:',e.message);}
      }
    } finally {item.busy=false;}
  }
  if(!test && !adapter) setInterval(poll,100).unref();
  function handle(m) {
    if(!/^faders\.[0-4]$/.test(m.context)) return;
    const item=active.get(m.context);
    if(m.event==='willDisappear') {
      active.delete(m.context);
      refreshed=0;
      if(!active.size && wave && snapshot) {
        void wave.meters.syncWaveLinkMeters(active,snapshot).catch(()=>{});
        snapshot=null;
      }
      if(item) light(item,null);
    }
    if(m.event==='willAppear') {
      const next={context:m.context,action:'channel',settings:m.settings};
      active.set(m.context,next);
      refreshed=0;
      if(test) light(next,'#ff5500');
      else return poll();
    }
    if(m.event==='slide' && item && Number.isInteger(m.value) && m.value>=0 && m.value<=100) {
      // Preserve the bottom stop and use the same even percentage for audio and display.
      item.next=m.value<=1 ? 0 : Math.round(m.value/2)*2;
      return drain(item);
    }
  }
  return {handle};
}
function connect(root) {
  const load=file=>require(path.join(root,'plugins','com.kylemcd.wavelink.sdPlugin',file));
  const {WaveLinkConnection}=load('wave-link-client.cjs');
  const {WaveLinkMeters}=load('wave-link-meters.cjs');
  const {resolveWaveLinkTarget,writeWaveLinkTarget}=load('wave-link-controls.cjs');
  const {getWaveLinkColor}=load('wave-link-colors.cjs');
  const {publishDialReadout}=load('masterhub-dial-osd.cjs');
  const colors=load('masterhub-lighting.json').channelColors || {};
  const connection=new WaveLinkConnection();
  const rgb=t=>colors[t.channelId]||getWaveLinkColor(t);
  return {
    meters:new WaveLinkMeters(connection,()=>{}), rgb,
    read:()=>connection.readWaveLinkState(),
    target:(state,settings)=>resolveWaveLinkTarget(state,'channel',settings),
    write:(target,level)=>writeWaveLinkTarget(connection,'channel',target,{level}),
    osd:(t,value)=>publishDialReadout({label:t.name,value,unit:'%',detail:t.detail,color:rgb(t)},
      {file:path.join(root,'masterhub-dial-osd.json')})
  };
}
module.exports={createFaders,led};
