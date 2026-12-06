'use strict';
const {createFfbDialFeedback}=require('./shared/simkit-ffb-dial-osd.cjs');
const {createLightingDialFeedback}=require('./shared/simkit-lighting-dial-osd.cjs');
const {publishDialReadout}=require('./shared/masterhub-dial-osd.cjs');

/** Owns only the two Sim Kit knobs; polling never changes a value or starts a popup. */
class SimkitKnobControls {
  constructor(client,{publish=publishDialReadout,now=Date.now}={}) {
    this.client=client;this.state=null;this.queue=Promise.resolve();this.active=null;this.busy=false;this.revision=0;
    this.ffb=createFfbDialFeedback(publish,now);this.lights=createLightingDialFeedback(publish,now);
  }
  updateState(state) {this.state=state;if(this.active==='ffb')this.ffb.observe(state?.iracing);else if(this.active==='lighting')this.lights.observe(state);}
  description(kind,settings) {
    if(kind==='ffb'){
      const value=this.state?.iracing;
      const available=value?.connected&&Number.isFinite(value.maxForceNm)&&value.maxForceNm>0;
      return {label:settings.label||'Force feedback',value:available?value.maxForceNm.toFixed(1):'NO SIM',unit:available?'Nm':'',color:[255,215,0]};
    }
    const light=this.lightTarget(settings);
    return {label:settings.label||'Sim lights',value:Number.isFinite(light?.brightness)?Math.round(light.brightness):'OFFLINE',unit:Number.isFinite(light?.brightness)?'%':'',detail:light?.name||'Start Sim Kit',color:[60,160,255]};
  }
  lightTarget(settings) {const profile=this.state?.lightingProfiles?.find(profile=>profile.id===settings.lightingProfileId);return settings.lightingDeviceId?profile?.devices?.find(device=>device.id===settings.lightingDeviceId):profile;}
  gesture(kind,settings,{ticks=0,press=false}={}) {
    const run=async()=>{
      if(!press&&(!Number.isInteger(ticks)||ticks===0))return;
      try {this.updateState(await this.client.readState());}catch {this.updateState(null);}
      this.active=kind;
      if(kind==='ffb'){
        this.ffb.begin(this.state?.iracing);
        // Press is display-only. Clockwise means stronger FFB, not a larger max-force value.
        if(press||!this.state?.iracing?.connected)return;
        const step=Number(settings.stepNm??settings.value??1);
        if(!Number.isFinite(step)||step<=0||step>10)throw Error('Sim Kit knobs: FFB step must be greater than zero and at most 10 Nm');
        let remaining=Math.min(20,Math.abs(ticks))*step;
        try {
          while(remaining>0.000001){const stepNm=Math.min(10,remaining);await this.client.execute({action:ticks>0?'iracing.ffb-increase':'iracing.ffb-decrease',stepNm});remaining-=stepNm;}
          this.updateState(await this.client.readState());
        }catch(error){this.ffb.failure();throw error;}
      }else if(kind==='lighting'){
        this.lights.begin(this.state,settings,press?'power':'brightness');
        if(!Number.isFinite(this.lightTarget(settings)?.brightness))return;
        const step=Number(settings.stepPercent??settings.value??5);
        if(!Number.isFinite(step)||step<=0||step>100)throw Error('Sim Kit knobs: lighting step must be between zero and 100 percent');
        const target={profileId:settings.lightingProfileId,deviceId:settings.lightingDeviceId||''};
        const command=press?{action:'lighting.power',...target,mode:'toggle'}:{action:'lighting.brightness',...target,operation:ticks>0?'increase':'decrease',amount:Math.min(100,Math.min(20,Math.abs(ticks))*step)};
        try{await this.client.execute(command);this.updateState(await this.client.readState());}catch(error){this.lights.failure();throw error;}
      }
    };
    const result=this.queue.then(async()=>{this.busy=true;this.revision++;try{return await run();}finally{this.busy=false;}});this.queue=result.catch(()=>{});return result;
  }
}
module.exports={SimkitKnobControls};
