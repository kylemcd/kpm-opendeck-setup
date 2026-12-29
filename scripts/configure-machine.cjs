'use strict';
const fs=require('node:fs'),path=require('node:path');
const {loadMachineEnvironment,expandMachineString,renderMachineTemplate}=require('../lib/machine-config.cjs');
const repo=path.resolve(__dirname,'..'),env=loadMachineEnvironment(),root=expandMachineString('${KPM_OPENDECK_DIR}',env),found={};
const read=file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
function walk(dir,callback){if(fs.existsSync(dir))for(const e of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())walk(f,callback);else if(e.isFile()&&f.endsWith('.json'))callback(f);}}
function set(key,value){if(typeof value==='string'&&value&&!env[key]&&!found[key])found[key]=value;}
const modules={'mh-01fe':'KEYPAD','mh-0200':'FADERS','mh-0202':'KNOBS','mh-0204':'ROLLERS','mh-0206':'DIAL'};
const profiles=path.join(root,'profiles');
if(fs.existsSync(profiles))for(const entry of fs.readdirSync(profiles)){const id=entry.replace(/\.json$/,'');for(const [prefix,name]of Object.entries(modules))if(id.startsWith(prefix))set('KPM_'+name+'_DEVICE_ID',id);if(id.startsWith('sd-'))set('KPM_STREAMDECK_XL_DEVICE_ID',id);}
const screens=new Map();
const aliases={'iracing ui':'IRACING',simhub:'SIMHUB','simpro manager 3':'SIMPRO','streamer.bot':'STREAMERBOT','obs studio (64bit)':'OBS',plexamp:'PLEXAMP',firefox:'FIREFOX',steam:'STEAM','trading paints':'TRADING_PAINTS','garage 61 telemetry agent':'GARAGE61','iracing screenshot tool':'SCREENSHOT','stream deck':'STREAMDECK','elgato wave link':'WAVELINK','sim kit':'SIMKIT'};
function inspect(v){if(!v||typeof v!=='object')return;
  if(v.settings){const s=v.settings,name=(s.name||v.states?.map(x=>x.text_override||x.text||'').join(' ')||'').replace(/\s+/g,' ').trim().toLowerCase(),alias=aliases[name];
    if(alias){set('KPM_'+alias+'_EXE',s.executable);set('KPM_'+alias+'_APP_ID',s.appId);}
    if(name==='chatgpt'){set('KPM_CHATGPT_EXE',s.executable);set('KPM_CHATGPT_APP_ID',s.appId);}
    if(v.action?.uuid==='com.kylemcd.masterhubknobs.lighting'||(v.context?.startsWith('Encoder.')&&s.action==='lighting.brightness'&&s.lightingDeviceId)){set('KPM_SIMKIT_LIGHTING_PROFILE_ID',s.lightingProfileId);set('KPM_SIMKIT_DESK_LIGHT_ID',s.lightingDeviceId);}
    if(s.action==='lighting.power'){set('KPM_SIMKIT_LIGHTING_PROFILE_ID',s.lightingProfileId);set('KPM_SIMKIT_LAMP_ID',s.lightingDeviceId);}
    if(s.screen)screens.set(s.screen,(screens.get(s.screen)||0)+1);
  }
  for(const value of Object.values(v)){if(typeof value==='string'){let m;if((m=value.match(/dashboard\.twitch\.tv\/u\/([^/]+)/)))set('KPM_TWITCH_CHANNEL',m[1]);if((m=value.match(/studio\.youtube\.com\/channel\/([^/]+)/)))set('KPM_YOUTUBE_CHANNEL_ID',m[1]);if(value.startsWith('https://linear.app/'))set('KPM_ISSUE_TRACKER_URL',value);}else if(value&&typeof value==='object')inspect(value);}
}
walk(profiles,file=>{try{inspect(read(file));}catch{}});
const ordered=[...screens].sort((a,b)=>b[1]-a[1]);set('KPM_MAIN_MONITOR_ID',ordered[0]?.[0]);set('KPM_TOP_MONITOR_ID',ordered[1]?.[0]);
try{set('KPM_STREAMERBOT_INSTANCE_ID',read(path.join(root,'settings/bot.streamer.streamdeck.sdPlugin.json')).instances[0]?.instanceId);}catch{}
try{const p=read(path.join(root,'settings/com.dreadheadhippy.ampdeckplus.sdPlugin.json'));for(const [key,field]of [['KPM_PLEX_PLAYER_URL','playerUrl'],['KPM_PLEX_SERVER_URL','plexServerUrl'],['KPM_PLEX_SERVER_NAME','plexServerName']])set(key,p[field]);}catch{}
(async()=>{
  if(process.argv.includes('--wave-link')){const {WaveLinkConnection}=require('../opendeck-wave-link/wave-link-client.cjs'),client=new WaveLinkConnection();try{const s=await client.readWaveLinkState();for(const c of s.channels)set('KPM_WAVELINK_'+c.name.toUpperCase().replace(/[^A-Z0-9]+/g,'_')+'_CHANNEL_ID',c.id);for(const m of s.mixes)set('KPM_WAVELINK_'+m.name.toUpperCase().replace(/[^A-Z0-9]+/g,'_')+'_ID',m.id);set('KPM_WAVELINK_OUTPUT_DEVICE_ID',s.mainOutput?.outputDeviceId);}finally{client.closeWaveLink();}}
  const local=path.join(repo,'.env.local');fs.appendFileSync(local,'\n'+Object.entries(found).map(([key,value])=>key+'='+JSON.stringify(value)+'\n').join(''));
  const bindings=loadMachineEnvironment();
  for(const [source,target]of [['opendeck-wave-link/masterhub-lighting.example.json','opendeck-wave-link/masterhub-lighting.json'],['opendeck-xl-migration/button-artwork/app-sources.example.json','private/app-sources.json']]){
    try{const rendered=renderMachineTemplate(read(path.join(repo,source)),bindings);fs.mkdirSync(path.dirname(path.join(repo,target)),{recursive:true});fs.writeFileSync(path.join(repo,target),JSON.stringify(rendered,null,2));}catch{console.log('Some bindings are missing for '+source+'. Fill .env.local and rerun.');}
  }
  console.log(JSON.stringify({discoveredSettings:Object.keys(found),installedConfigurationChanged:false,review:'Review .env.local before restoring. Multiple matching devices or monitors may need manual selection.'},null,2));
})().catch(error=>{console.error(error.message);process.exitCode=1;});
