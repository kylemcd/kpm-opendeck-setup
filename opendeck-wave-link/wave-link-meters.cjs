'use strict';
const {resolveWaveLinkTarget}=require('./wave-link-controls.cjs');
const meterKey=(type,id,subId='')=>`${type}:${id}:${subId}`;

/** Subscribes only to visible Wave Link level meters, and stores amplitude percentages without recording audio. */
class WaveLinkMeters {
  constructor(connection,onChange){
    this.connection=connection;this.onChange=onChange;this.levels=new Map();this.subscriptions=new Map();this.syncing=false;
    connection.on('disconnected',()=>{this.levels.clear();this.subscriptions.clear();});
    connection.on('notification',message=>{
      if(message.method!=='levelMeterChanged')return;
      for(const [group,type] of [['channels','channel'],['mixes','mix'],['inputDevices','input'],['outputDevices','output']]){
        for(const entry of message.params?.[group]||[]){
          const percent=Math.max(Number(entry.levelLeftPercentage)||0,Number(entry.levelRightPercentage)||0);
          // Wave Link 3.5's *Percentage fields are normalized 0..1, as verified against the live audio feed.
          this.levels.set(meterKey(type,entry.id,entry.subId),{level:Math.max(0,Math.min(1,percent)),time:Date.now()});
        }
      }
      this.onChange();
    });
  }
  readWaveLinkMeter(type,target){
    const id=type==='channel'?target.channelId:['input','output'].includes(type)?target.deviceId:target.id;
    const subId=type==='channel'?target.mixId:['input','output'].includes(type)?target.id:'';
    const entry=this.levels.get(meterKey(type,id,subId))||this.levels.get(meterKey(type,id));
    return entry&&Date.now()-entry.time<2000?entry.level:0;
  }
  async syncWaveLinkMeters(contexts,state){
    if(this.syncing||!state)return;
    this.syncing=true;
    try{
      const wanted=new Map();
      for(const instance of contexts.values()){
        if(!/Levelmeter/.test(instance.settings.actionStyle||'')&&!/^mh-(0200|0202|0206)-/.test(instance.context||''))continue;
        const type=instance.action.split('.').at(-1);
        if(type==='switchoutput')continue;
        try{
          const target=resolveWaveLinkTarget(state,type,instance.settings);
          const id=type==='channel'?target.channelId:['input','output'].includes(type)?target.deviceId:target.id;
          // Channel meters are identified only by channel ID. A mix ID here is accepted but produces no telemetry.
          const subId=['input','output'].includes(type)?target.id:undefined;
          wanted.set(meterKey(type,id,subId),{type,id,...(subId?{subId}:{}),isEnabled:true});
        }catch{}
      }
      for(const [key,subscription]of this.subscriptions)if(!wanted.has(key)){
        await this.connection.callWaveLink('setSubscription',{levelMeterChanged:{...subscription,isEnabled:false}});this.subscriptions.delete(key);
      }
      for(const [key,subscription]of wanted)if(!this.subscriptions.has(key)){
        await this.connection.callWaveLink('setSubscription',{levelMeterChanged:subscription});this.subscriptions.set(key,subscription);
      }
    }finally{this.syncing=false;}
  }
}
module.exports={WaveLinkMeters};
