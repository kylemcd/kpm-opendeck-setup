'use strict';
const fs=require('node:fs'),path=require('node:path');
const {expandMachineString,renderMachineTemplate}=require('./machine-config.cjs');
const credential=/token|password|secret|credential|authorization|api.?key/i;
function inside(root,relative){const full=path.resolve(root,relative);if(full===path.resolve(root)||!full.startsWith(path.resolve(root)+path.sep))throw Error('Configuration path escapes its root');return full;}
function read(file){return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));}
function preserveCredentials(incoming,previous){
  if(!incoming||typeof incoming!=='object')return incoming;
  for(const [key,value]of Object.entries(incoming)){
    if(credential.test(key)&&typeof value==='string'&&!value&&typeof previous?.[key]==='string')incoming[key]=previous[key];
    else if(value&&typeof value==='object')preserveCredentials(value,previous?.[key]);
  }return incoming;
}
// Translate the two retired actions in memory. Keep the original snapshot and other dials intact.
function upgradeKnobs(profile){
  if(!Array.isArray(profile?.sliders))return;
  for(const dial of profile.sliders){
    const id=dial?.action?.uuid;
    const light=id==='com.kylemcd.masterhubknobs.lighting';
    if(!light&&id!=='com.kylemcd.masterhubknobs.ffb')continue;
    const template=read(path.join(__dirname,'../config/templates/profiles/${KPM_KNOBS_DEVICE_ID}/Wave Link.json'));
    const native=template.sliders.find(s=>s?.settings?.action===(light?'lighting.brightness':'iracing.ffb-increase'));
    const old=dial.settings||{},settings=native.settings;
    if(old.label)settings.label=old.label;
    if(light){
      settings.lightingProfileId=old.lightingProfileId||settings.lightingProfileId;
      settings.lightingDeviceId=old.lightingDeviceId??'';
      settings.value=old.stepPercent??old.value??5;
    }else settings.dialSteps=old.stepsPerTick??old.stepNm??old.value??1;
    for(const state of dial.states??[]){
      if(state.image?.startsWith('plugins/com.kylemcd.masterhubknobs.sdPlugin/'))state.image=native.action.icon;
    }
    dial.action=native.action;
    dial.settings=settings;
  }
}
/** Prepare every file before any installed configuration is written. */
function prepareRestore({repo,env,privateMode=false,includeLegacy=false,artwork=false}){
  if(includeLegacy&&!privateMode)throw Error('--include-legacy requires --private');
  const source=privateMode?expandMachineString('${KPM_PRIVATE_CONFIG_DIR}',env):repo;
  if(!source)throw Error('Set KPM_PRIVATE_CONFIG_DIR to your private config snapshot');
  const manifest=read(path.join(source,privateMode?'restore-manifest.json':'config/template-manifest.json'));
  const items=privateMode?[...manifest.current,...includeLegacy?manifest.legacy:[]]:manifest.templates;
  const files=[],missing=new Set();
  for(const item of items){
    const relative=privateMode?item.file.replace(/^config\//,''):item.file;
    const value=read(inside(source,relative));
    if(privateMode)upgradeKnobs(value);
    for(const token of (JSON.stringify([item.destination,value]).match(/\$\{[A-Z][A-Z0-9_]*\}/g)||[]))try{expandMachineString(token,env);}catch{missing.add(token.slice(2,-1));}
    if(!missing.size){const destination=expandMachineString(item.destination,env);inside(expandMachineString('${KPM_OPENDECK_DIR}',env),destination);files.push({destination,value:renderMachineTemplate(value,env,{artwork})});}
  }
  if(missing.size)return {files:[],missing:[...missing].sort(),count:items.length};
  return {files,missing:[],count:items.length,images:privateMode?inside(source,manifest.images.replace(/^config\//,'')):null};
}
function applyRestore(plan,{root,backup}){
  if(plan.missing.length)throw Error('Missing machine settings: '+plan.missing.join(', '));
  for(const {destination,value}of plan.files){const target=inside(root,destination);let previous;
    if(fs.existsSync(target)){previous=read(target);const saved=inside(backup,destination);fs.mkdirSync(path.dirname(saved),{recursive:true});fs.copyFileSync(target,saved);}
    preserveCredentials(value,previous);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,JSON.stringify(value,null,2));
  }
  if(plan.images&&fs.existsSync(plan.images)){const images=path.join(root,'images');if(fs.existsSync(images))fs.cpSync(images,path.join(backup,'images'),{recursive:true});fs.cpSync(plan.images,images,{recursive:true});}
}
module.exports={prepareRestore,applyRestore,preserveCredentials,inside};
