'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const repo=path.resolve(__dirname,'..');
const optional=new Set(['KPM_PLEX_SERVER_URL','KPM_PLEX_SERVER_NAME','KPM_TWITCH_CHANNEL','KPM_YOUTUBE_CHANNEL_ID','KPM_ISSUE_TRACKER_URL','KPM_PRIVATE_CONFIG_DIR']);
const numeric=new Set(['KPM_STREAMERBOT_PORT','KPM_MQTT_PORT','KPM_READOUT_PORT']);
/** Loads local machine settings as data; dotenv values never execute shell commands. */
function loadMachineEnvironment({file=path.join(repo,'.env.local'),base=process.env}={}){
  const env={USERPROFILE:base.USERPROFILE||os.homedir(),PROGRAM_FILES:base.ProgramFiles||'C:/Program Files',PROGRAM_FILES_X86:base['ProgramFiles(x86)']||'C:/Program Files (x86)',...base};
  env.KPM_OPENDECK_DIR??=path.join(env.APPDATA||path.join(env.USERPROFILE,'AppData/Roaming'),'opendeck');
  env.KPM_BACKUP_DIR??=path.join(env.USERPROFILE,'Documents/OpenDeck Backups');
  env.KPM_STREAMERBOT_DATA_DIR??=path.join(env.USERPROFILE,'Documents/Streamer Bot/data');
  env.KPM_PLEX_PLAYER_URL??='http://127.0.0.1:32500';env.KPM_STREAMERBOT_PORT??='8059';
  if(fs.existsSync(file))for(const line of fs.readFileSync(file,'utf8').split(/\r?\n/)){
    const match=line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);if(!match)continue;let value=match[2];
    if(value.startsWith('"')){try{value=JSON.parse(value);}catch{throw Error('Machine config: invalid quoted value for '+match[1]);}}
    else if(value.startsWith("'")&&value.endsWith("'"))value=value.slice(1,-1);
    // Explicit process settings take precedence over the ignored local file.
    if(base[match[1]]===undefined)env[match[1]]=value;
  }
  return env;
}
/** Expands named placeholders, rejecting missing bindings before a restore writes files. */
function expandMachineString(value,env=loadMachineEnvironment(),{allowMissing=false}={}){
  let current=value;const missing=new Set();
  for(let count=0;count<12;count++){
    let changed=false;
    current=current.replace(/\$\{([A-Z][A-Z0-9_]*)\}/g,(token,key)=>{
      const found=env[key];if(found===undefined||found===''){if(optional.has(key))return '';missing.add(key);return allowMissing?token:'';}
      changed=true;return String(found);
    });
    if(!changed)break;if(count===11&&/\$\{[A-Z]/.test(current))throw Error('Machine config: cyclic placeholder');
  }
  if(missing.size&&!allowMissing)throw Error('Set these values in .env.local: '+[...missing].sort().join(', '));
  return current;
}
/** Renders profile keys and values; only declared port variables become numbers. */
function renderMachineTemplate(value,env=loadMachineEnvironment(),{artwork=false}={}){
  if(Array.isArray(value))return value.map(item=>renderMachineTemplate(item,env,{artwork}));
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[expandMachineString(key,env),renderMachineTemplate(item,env,{artwork})]));
  if(typeof value!=='string')return value;
  if(artwork&&value.startsWith('@dial-art/'))return 'data:image/png;base64,'+require('../opendeck-xl-migration/dial-page-artwork.cjs').renderDialPageArtwork(value.slice(10)).toString('base64');
  const name=value.match(/^\$\{([A-Z][A-Z0-9_]*)\}$/)?.[1];const expanded=expandMachineString(value,env);
  if(numeric.has(name)){const port=Number(expanded);if(!Number.isInteger(port)||port<1||port>65535)throw Error('Machine config: invalid port '+name);return port;}
  return expanded;
}
module.exports={loadMachineEnvironment,expandMachineString,renderMachineTemplate};
