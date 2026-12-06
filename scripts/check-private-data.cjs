'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const {loadMachineEnvironment}=require('../lib/machine-config.cjs');
const repo=path.resolve(__dirname,'..'),env=loadMachineEnvironment(),credential=/token|password|secret|credential|authorization|api.?key/i,secrets=new Set(),privateValues=new Map(),failures=[];
function collect(v){if(!v||typeof v!=='object')return;for(const [k,item]of Object.entries(v)){if(credential.test(k)&&typeof item==='string'&&item.length>=8)secrets.add(item);else if(item&&typeof item==='object')collect(item);}}
function walk(dir,fn){if(fs.existsSync(dir))for(const e of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,e.name);if(e.isDirectory())walk(file,fn);else if(e.isFile())fn(file);}}
for(const folder of ['profiles','settings'])walk(path.join(env.APPDATA||'','opendeck',folder),file=>{if(file.endsWith('.json'))try{collect(JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')));}catch{}});
try{secrets.add(JSON.parse(fs.readFileSync(path.join(env.APPDATA,'opendeck/plugins/com.kylemcd.wavelink.sdPlugin/masterhub-readout-bridge.json'))).key);}catch{}
for(const [key,value]of Object.entries(env))if(key.startsWith('KPM_')&&typeof value==='string'&&value.length>6&&/(?:DEVICE_ID|MONITOR_ID|INSTANCE_ID|LIGHT_ID|PROFILE_ID|CHANNEL_ID|MIX_ID|SERVER_URL|SERVER_NAME|TWITCH_CHANNEL|YOUTUBE_CHANNEL_ID|ISSUE_TRACKER_URL)$/.test(key))privateValues.set(value,key);
const files=cp.execFileSync('git',['ls-files','--cached','-z'],{cwd:repo,encoding:'utf8'}).split('\0').filter(Boolean);
if(!files.length)throw Error('Stage the intended source before checking');
// Read the actual index, including content changed since staging.
const batch=cp.spawnSync('git',['cat-file','--batch'],{cwd:repo,input:files.map(f=>':'+f+'\n').join(''),maxBuffer:80*1024*1024});if(batch.status!==0)throw Error('Could not read Git index');let offset=0;
function inspectText(file,text){
  for(const secret of secrets)if(secret&&text.includes(secret)){failures.push(file+' contains a local credential');break;}
  for(const [value,key]of privateValues)if(text.includes(value)||text.includes(value.replaceAll('\\','\\\\'))){failures.push(file+' contains machine binding '+key);break;}
  if(/\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|sk_live_[A-Za-z0-9]{20,}|AKIA[A-Z0-9]{16})\b/.test(text))failures.push(file+' contains a credential-shaped value');
  if(/[A-Z]:[\\/]+Users[\\/]+(?!Public\b|Default\b)[^\\/\s"']+/i.test(text))failures.push(file+' contains a literal user home');
  if((text.match(/\b(?:192\.168|10\.\d+)\.\d+\.\d+\b/g)||[]).some(ip=>ip.split('.').every(o=>Number(o)<=255))||/https?:\/\/[^\s"']*\.plex\.direct/i.test(text))failures.push(file+' contains a private network address');
  if(/data:image\/[^;,]+;base64,[A-Za-z0-9+/]{200}/.test(text))failures.push(file+' contains embedded artwork');
}
for(const file of files){const end=batch.stdout.indexOf(10,offset),header=batch.stdout.subarray(offset,end).toString(),size=Number(header.split(' ').at(-1));if(!Number.isFinite(size))throw Error('Could not read indexed '+file);const bytes=batch.stdout.subarray(end+1,end+1+size);offset=end+size+2;
  if(/(^|\/)(node_modules|target|backups|private)(\/|$)|^config\/(current|legacy|images)\/|^docs\/layouts\/|button-artwork\/(app-icons|rendered|retained-assets)\/|\.settings-source$|masterhub-readout-bridge\.json$|stream-deck-connection\.json$|\.(exe|dll|pdb|zip)$/i.test(file)||/(^|\/)\.env(?:\.|$)/.test(file)&&!file.endsWith('.env.example'))failures.push(file+' is runtime/private output');
  if(bytes.length>95*1024*1024)failures.push(file+' is too large');
  inspectText(file,bytes.toString('utf8'));
  if(file.endsWith('.json'))try{const value=JSON.parse(bytes.toString('utf8'));function check(v){if(!v||typeof v!=='object')return;for(const[k,x]of Object.entries(v)){if(file.startsWith('config/')&&credential.test(k)&&typeof x==='string'&&x)failures.push(file+' has a populated credential field');if(k==='byteCode'&&typeof x==='string')inspectText(file+' decoded action',Buffer.from(x,'base64').toString('utf8'));if(x&&typeof x==='object')check(x);}}check(value);}catch{}
}
if(failures.length){console.error([...new Set(failures)].join('\n'));process.exitCode=1;}else console.log(JSON.stringify({indexedFilesChecked:files.length,localCredentialsChecked:secrets.size,machineBindingsChecked:privateValues.size,privateValuesFound:0}));
