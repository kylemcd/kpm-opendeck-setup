'use strict';
const path = require('node:path');
const { spawn } = require('node:child_process');
const WebSocket = require('ws');
const { ProgramGestures } = require('./program-gestures.cjs');
const {ProgramCatalog}=require('./program-catalog.cjs');
const catalog=new ProgramCatalog();let discovering;
const args = process.argv.slice(2);
const option = name => args[args.indexOf(name) + 1];
const host = new WebSocket(`ws://127.0.0.1:${Number(option('-port'))}`);
const contexts = new Map();
const send = (event, context, payload = {}) => {
  if (host.readyState === WebSocket.OPEN) host.send(JSON.stringify({ event, context, payload,action:'com.kylemcd.programs.application' }));
};

/** Send settings as JSON on stdin, never as shell command text. */
function controlProgram(operation, settings) {
  return new Promise((resolve, reject) => {
    const child = spawn(path.join(__dirname, 'ProgramControl.exe'), [operation], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let output = '', errors = '';
    const timeout = setTimeout(() => { child.kill(); reject(new Error('Programs action timed out')); }, 12000);
    child.stdout.on('data', data => { output += data; });
    child.stderr.on('data', data => { errors += data; });
    child.once('error', error => { clearTimeout(timeout); reject(error); });
    child.once('close', code => {
      clearTimeout(timeout);
      if (code) return reject(new Error(errors.trim() || 'Programs helper failed'));
      try { resolve(JSON.parse(output)); } catch { reject(new Error('Programs helper returned invalid JSON')); }
    });
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify(settings));
  });
}
const gestures = new ProgramGestures(async (operation, settings, context) => {
  try {
    const result = await controlProgram(operation, settings);
    if (result.ok) send('showOk', context);
    else { send('showAlert', context); console.error(`Programs ${operation}: ${settings.name}: ${result.reason}`); }
  } catch (error) { send('showAlert', context); console.error(`Programs action: ${settings.name}: ${error.message}`); }
});
host.on('open', () => host.send(JSON.stringify({ event: option('-registerEvent') || 'registerPlugin', uuid: option('-pluginUUID') })));
host.on('message', async raw => {
  try {
    const message = JSON.parse(raw.toString());
    const rawSettings = message.payload?.settings;const settings=rawSettings?catalog.resolve(rawSettings):contexts.get(message.context);
    if(message.event==='sendToPlugin'&&message.payload?.event==='programCatalog'){let error='';try{if(message.payload.refresh||catalog.entries.size<20){discovering??=catalog.discover().finally(()=>{discovering=null;});await discovering;}}catch(e){error=e.message;}const selected=catalog.resolve(contexts.get(message.context)||{});send('sendToPropertyInspector',message.context,{event:'programCatalog',programs:catalog.list(),selectedProgramId:selected.programId||'',error});return;}
    if (message.event === 'willAppear' || message.event === 'didReceiveSettings') {contexts.set(message.context, settings);if(JSON.stringify(rawSettings)!==JSON.stringify(settings))send('setSettings',message.context,settings);if(settings?.programId){send('setTitle',message.context,{title:'',target:0});send('setImage',message.context,{image:catalog.image(settings),target:0});}}
    if (message.event === 'willDisappear') { gestures.cancel(message.context); contexts.delete(message.context); }
    if (message.event === 'keyDown') gestures.down(message.context, settings || contexts.get(message.context) || {});
    if (message.event === 'keyUp') void gestures.up(message.context);
  } catch (error) { console.error('Programs event: ' + error.message); }
});
host.on('error', error => console.error('Programs connection: ' + error.message));
host.on('close', () => process.exit(0));
