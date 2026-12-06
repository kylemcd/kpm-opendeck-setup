'use strict';
const WebSocket=require('ws');
const {SimkitKnobClient}=require('./simkit-knob-client.cjs');
const {SimkitKnobControls}=require('./simkit-knob-controls.cjs');
const {publishDialReadout,renderDialReadout}=require('./shared/masterhub-dial-osd.cjs');
const args=Object.fromEntries(process.argv.slice(2).flatMap((value,index,all)=>value.startsWith('-')?[[value,all[index+1]]]:[]));
if(!Number.isInteger(Number(args['-port']))||!args['-pluginUUID'])throw Error('MasterHUB knobs: OpenDeck launch arguments required');
const host=new WebSocket(`ws://127.0.0.1:${Number(args['-port'])}`),client=new SimkitKnobClient();
const publish=(readout,options)=>publishDialReadout(readout,{...options,...process.env.MASTERHUB_KNOB_OSD_FILE?{file:process.env.MASTERHUB_KNOB_OSD_FILE}:{}});
const controls=new SimkitKnobControls(client,{publish}),contexts=new Map(),images=new Map();
const kind=action=>action==='com.kylemcd.masterhubknobs.ffb'?'ffb':action==='com.kylemcd.masterhubknobs.lighting'?'lighting':null;
const send=(event,context,payload,action)=>{if(host.readyState===WebSocket.OPEN)host.send(JSON.stringify({event,context,payload,...action?{action}:{}}));};
function renderAll(){for(const [context,instance] of contexts){const image=renderDialReadout(controls.description(instance.kind,instance.settings));if(images.get(context)===image)continue;images.set(context,image);send('setTitle',context,{title:'',target:0});send('setImage',context,{image,target:0});send('setFeedback',context,{canvas:image});}}
let closed=false,polling=false;
async function poll(){if(closed||polling||controls.busy||!contexts.size)return;polling=true;const revision=controls.revision;try{const state=await client.readState();if(!controls.busy&&controls.revision===revision)controls.updateState(state);}catch{if(!controls.busy&&controls.revision===revision)controls.updateState(null);}finally{polling=false;if(!closed&&!controls.busy)renderAll();}}
host.on('open',()=>{host.send(JSON.stringify({event:args['-registerEvent']||'registerPlugin',uuid:args['-pluginUUID']}));console.log('MasterHUB Sim Kit knobs registered');});
host.on('message',async bytes=>{
  let event;try{event=JSON.parse(bytes);}catch{return;}
  const {context,action,payload={}}=event,type=kind(action);if(!context)return;
  if(event.event==='willDisappear'){contexts.delete(context);images.delete(context);return;}
  if(!type)return;
  if(['willAppear','didReceiveSettings'].includes(event.event)){contexts.set(context,{kind:type,settings:payload.settings||{}});void poll();return;}
  if(event.event==='sendToPlugin'){
    try{const state=await client.readState();send('sendToPropertyInspector',context,{event:'catalog',profiles:(state.lightingProfiles||[]).map(profile=>({id:profile.id,name:profile.name,devices:(profile.devices||[]).map(device=>({id:device.id,name:device.name}))}))},action);}catch{send('sendToPropertyInspector',context,{event:'catalog',profiles:[],error:'Start Sim Kit'},action);}return;
  }
  const instance=contexts.get(context);if(!instance)return;
  if(event.event!=='dialRotate'&&event.event!=='dialDown'&&event.event!=='touchTap')return;
  try{await controls.gesture(type,instance.settings,{ticks:Number(payload.ticks),press:event.event!=='dialRotate'});renderAll();}
  catch{console.error('MasterHUB Sim Kit knob: action was not confirmed');send('showAlert',context,{});}
});
const timer=setInterval(()=>{void poll();},200);
host.on('error',()=>console.error('MasterHUB knobs: OpenDeck connection failed'));
host.on('close',()=>{closed=true;clearInterval(timer);process.exit(0);});
