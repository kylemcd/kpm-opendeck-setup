'use strict';

/** Apply physical fader positions directly; replace intermediate moves while a write is in flight. */
class MasterhubAbsoluteFaders {
  constructor(apply,{onApplied=()=>{},onError=()=>{}}={}){this.apply=apply;this.onApplied=onApplied;this.onError=onError;this.controls=new Map();this.positions=new Map();this.jobs=new Map();}
  static key(context){const device=context.split('.')[0],match=context.match(/\.Encoder\.(\d+)\.\d+$/);return /^mh-0200-/.test(device)&&match?device+'/'+match[1]:null;}
  register(instance){const key=MasterhubAbsoluteFaders.key(instance.context);if(!key)return;this.controls.set(key,instance);if(this.positions.has(key))this.enqueue(instance,this.positions.get(key));}
  forget(context){const key=MasterhubAbsoluteFaders.key(context);if(key&&this.controls.get(key)?.context===context){this.controls.delete(key);const job=this.jobs.get(key);if(job)job.pending=null;}}
  position(device,index,percent){if(!/^mh-0200-[A-Za-z0-9-]+$/.test(device)||!Number.isInteger(index)||index<0||index>4||!Number.isInteger(percent)||percent<0||percent>100)return false;const key=device+'/'+index;this.positions.set(key,percent);const instance=this.controls.get(key);if(instance)this.enqueue(instance,percent);return true;}
  enqueue(instance,percent){const key=MasterhubAbsoluteFaders.key(instance.context);let job=this.jobs.get(key);if(!job){job={pending:null,running:false};this.jobs.set(key,job);}job.pending={instance,percent:percent<=1?0:percent>=99?100:percent};if(job.running)return;job.running=true;job.done=this.drain(job).finally(()=>{job.running=false;});}
  async drain(job){while(job.pending){const next=job.pending;job.pending=null;try{const state=await this.apply(next.instance,next.percent);if(!job.pending)this.onApplied(next.instance,next.percent,state);}catch(error){this.onError(next.instance,error);}}}
  async idle(){await Promise.all([...this.jobs.values()].map(j=>j.done));}
}
module.exports={MasterhubAbsoluteFaders};
