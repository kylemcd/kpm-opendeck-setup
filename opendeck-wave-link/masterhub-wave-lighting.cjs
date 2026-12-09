'use strict';
const net=require('node:net');
const fs=require('node:fs');
const path=require('node:path');
const {resolveWaveLinkTarget}=require('./wave-link-controls.cjs');
const {getWaveLinkColor}=require('./wave-link-colors.cjs');

/** Maps a control's live audio peak to its own channel color and LED brightness, without touching audio volume. */
function getMasterhubWaveLight(instance,state,readMeter,channelColors={}){
  if(instance.controller!=='Encoder'||!/^mh-(0200|0202)-/.test(instance.context))return null;
  const [device,, ,position]=instance.context.split('.');
  const type=instance.action.split('.').at(-1);
  const target=resolveWaveLinkTarget(state,type,instance.settings);
  const override=channelColors[target.channelId];
  const rgb=Array.isArray(override)&&override.length===3&&override.every(v=>Number.isInteger(v)&&v>=0&&v<=255)?override:getWaveLinkColor(target);
  const peak=target.isMuted?0:Math.max(0,Math.min(1,readMeter(type,target)));
  // A dim baseline keeps channel identity visible through silence. The rest follows the audio, not the volume setting.
  const brightness=Math.round(26+Math.sqrt(peak)*229);
  return {key:`${device}/${position}`,payload:{state:'ON',color:{r:rgb[0],g:rgb[1],b:rgb[2]},brightness,effect:'Solid'}};
}

/** Uses the MasterHUB driver's supported MQTT lighting interface through a broker bound only to loopback. */
class MasterhubWaveLighting {
  constructor(config,onError=console.error,onFaderPosition=()=>{}){this.config=config;this.onError=onError;this.onFaderPosition=onFaderPosition;this.last=new Map();this.applied=new Map();this.confirmed=new Map();this.frames=0;this.statusAt=0;this.diagnosticsUntil=Date.now()+5*60*1000;}
  async startMasterhubLighting(){
    const {Aedes}=await import('aedes');
    this.broker=await Aedes.createBroker({heartbeatInterval:0});
    this.broker.on('clientError',(client,error)=>this.onError('MasterHUB lighting client: '+error.message));
    this.broker.on('subscribe',subscriptions=>{
      for(const item of subscriptions){
        if(item.topic===`${this.config.prefix}/+/+/set`||item.topic.startsWith(this.config.prefix+'/'))this.last.clear();
      }
    });
    this.broker.on('publish',(packet,client)=>{
      if(client&&this.config.absoluteFaders&&packet.topic.startsWith(this.config.prefix+'/')&&packet.topic.endsWith('/position')){
        const parts=packet.topic.slice(this.config.prefix.length+1).split('/');
        if(parts.length===3&&/^mh-0200-[A-Za-z0-9-]+$/.test(parts[0])&&/^[0-4]$/.test(parts[1])&&/^(?:100|[0-9]{1,2})$/.test(packet.payload.toString())){this.onFaderPosition(parts[0],Number(parts[1]),Number(packet.payload.toString()));}
        return;
      }
      const key=packet.topic.startsWith(this.config.prefix+'/')&&packet.topic.endsWith('/state')
        ?packet.topic.slice(this.config.prefix.length+1,-6):'';
      if(!client||!/^mh-[^/]+\/\d+$/.test(key))return;
      try{
        const state=JSON.parse(packet.payload.toString());this.confirmed.set(packet.topic,state);
        // On startup the driver subscribes before its LEDs finish discovery. Retry controls it still reports OFF.
        if(state.state==='OFF')this.last.delete(key);
      }catch{}
    });
    this.server=net.createServer(this.broker.handle);
    await new Promise((resolve,reject)=>{this.server.once('error',reject);this.server.listen(this.config.port,'127.0.0.1',resolve);});
    this.server.on('error',error=>this.onError('MasterHUB lighting server: '+error.message));
  }
  updateMasterhubLighting(contexts,state,readMeter){
    if(!this.broker)return;
    const wanted=new Set(),lights=new Map();
    if(state)for(const instance of contexts.values()){
      let light;try{light=getMasterhubWaveLight(instance,state,readMeter,this.config.channelColors);}catch{continue;}
      if(!light)continue;
      lights.set(light.key,light);
    }
    // Non-audio knobs retain their identity even when Wave Link is disconnected.
    for(const [key,rgb] of Object.entries(this.config.fixedLights||{})){
      if(!/^mh-[^/]+\/\d+$/.test(key)||!Array.isArray(rgb)||rgb.length!==3||rgb.some(v=>!Number.isInteger(v)||v<0||v>255))continue;
      lights.set(key,{key,payload:{state:'ON',color:{r:rgb[0],g:rgb[1],b:rgb[2]},brightness:255,effect:'Solid'}});
    }
    for(const light of lights.values()){
      wanted.add(light.key);
      const signature=JSON.stringify(light.payload),previous=this.last.get(light.key);
      if(signature===previous)continue;
      // Keep tiny fluctuations from flooding the USB lighting command queue.
      const old=this.applied.get(light.key);
      if(old&&old.color.r===light.payload.color.r&&old.color.g===light.payload.color.g&&old.color.b===light.payload.color.b&&Math.abs(old.brightness-light.payload.brightness)<4&&previous)continue;
      this.last.set(light.key,signature);this.applied.set(light.key,light.payload);this.frames++;
      this.broker.publish({topic:`${this.config.prefix}/${light.key}/set`,payload:Buffer.from(signature),qos:0,retain:false},error=>{if(error)this.onError('MasterHUB lighting publish: '+error.message);});
    }
    for(const key of this.last.keys())if(!wanted.has(key)){
      this.broker.publish({topic:`${this.config.prefix}/${key}/set`,payload:Buffer.from('{"state":"OFF"}'),qos:0,retain:false},()=>{});
      this.last.delete(key);this.applied.delete(key);
    }
    // Keep a short startup diagnostic snapshot, then stop periodic disk writes.
    if(Date.now()<this.diagnosticsUntil&&Date.now()-this.statusAt>1000){
      this.statusAt=Date.now();
      fs.writeFileSync(path.join(__dirname,'lighting-status.json'),JSON.stringify({updated:new Date().toISOString(),clients:this.broker.connectedClients,frames:this.frames,lights:Object.fromEntries(this.applied),confirmed:Object.fromEntries(this.confirmed)},null,2));
    }
  }
  closeMasterhubLighting(){this.server?.close();void this.broker?.close();}
}
module.exports={MasterhubWaveLighting,getMasterhubWaveLight};
