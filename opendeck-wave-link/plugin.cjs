'use strict';
const WebSocket = require('ws');
const { WaveLinkConnection } = require('./wave-link-client.cjs');
const { WaveLinkControls, normalizeWaveLinkSettings, resolveWaveLinkTarget, writeWaveLinkTarget } = require('./wave-link-controls.cjs');
const {MasterhubAbsoluteFaders}=require('./masterhub-absolute-faders.cjs');
const { getWaveLinkColor } = require('./wave-link-colors.cjs');
const { publishDialReadout } = require('./masterhub-dial-osd.cjs');
const { renderWaveLinkKey, renderWaveLinkDial } = require('./wave-link-design.cjs');
const { WaveLinkMeters } = require('./wave-link-meters.cjs');
const { rasterizeWaveLinkSvg } = require('./wave-link-raster.cjs');
const fs=require('node:fs');
const path=require('node:path');
const {MasterhubWaveLighting}=require('./masterhub-wave-lighting.cjs');
const { startMasterhubReadoutBridge } = require('./masterhub-readout-bridge.cjs');

const argumentsMap = Object.fromEntries(process.argv.slice(2).reduce((pairs, value, index, values) => {
  if (value.startsWith('-')) pairs.push([value, values[index + 1]]); return pairs;
}, []));
const hostPort = Number(argumentsMap['-port']);
if (!hostPort || !argumentsMap['-pluginUUID']) throw new Error('Wave Link plugin: OpenDeck launch arguments are required');
const host = new WebSocket(`ws://127.0.0.1:${hostPort}`);
const connection = new WaveLinkConnection(process.env.WAVELINK_PORT ? Number(process.env.WAVELINK_PORT) : undefined);
const controls = new WaveLinkControls(connection);
const contexts = new Map();
let waveState = null, offlineMessage = 'Start Wave Link', polling = false, closing = false;
let waveStateRevision=0;
const lastDisplays = new Map();
const actionType = action => action.split('.').at(-1);
let meterRenderTimer;
const meters=new WaveLinkMeters(connection,()=>{
  if(meterRenderTimer)return;
  meterRenderTimer=setTimeout(()=>{meterRenderTimer=null;renderAllControls();},100);
});
const readMeter=(type,target)=>meters.readWaveLinkMeter(type,target);
const lightingConfig=path.join(__dirname,'masterhub-lighting.json');
const absoluteFaders=new MasterhubAbsoluteFaders(async(instance,percent)=>{
  const revision=++waveStateRevision,type=actionType(instance.action),state=waveState||await connection.readWaveLinkState();
  const target=resolveWaveLinkTarget(state,type,instance.settings);
  await writeWaveLinkTarget(connection,type,target,{level:percent/100});
  const confirmed=await connection.readWaveLinkState();if(revision===waveStateRevision){waveState=confirmed;renderAllControls();}return confirmed;
},{onApplied:(instance,percent,state)=>{const target=resolveWaveLinkTarget(state,actionType(instance.action),instance.settings);publishDialReadout({label:instance.settings.label||target.name,value:Math.round(target.level*100),unit:'%',detail:target.detail,color:getMasterhubReadoutColor(target)});},onError:reportControlError});
const lighting=!process.env.WAVELINK_PORT&&fs.existsSync(lightingConfig)?new MasterhubWaveLighting(JSON.parse(fs.readFileSync(lightingConfig,'utf8')),console.error,(device,index,percent)=>absoluteFaders.position(device,index,percent)):null;
if(lighting)void lighting.startMasterhubLighting().then(()=>lighting.updateMasterhubLighting(contexts,waveState,readMeter)).catch(error=>console.error('MasterHUB lighting: '+error.message));
let readoutBridge;
const readoutBridgeConfig = path.join(__dirname, 'masterhub-readout-bridge.json');
if (!process.env.WAVELINK_PORT && fs.existsSync(readoutBridgeConfig)) {
  void startMasterhubReadoutBridge(JSON.parse(fs.readFileSync(readoutBridgeConfig, 'utf8'))).then(server => { readoutBridge = server; }).catch(error => console.error('MasterHUB readout bridge: ' + error.message));
}

function sendHostEvent(event, context, payload, action) {
  if (host.readyState === WebSocket.OPEN) host.send(JSON.stringify({ event, context, payload, ...(action ? { action } : {}) }));
}
function getMasterhubReadoutColor(target){return lighting?.config.channelColors?.[target.channelId]||getWaveLinkColor(target);}
function renderControl(instance) {
  const encoder=instance.controller==='Encoder';
  const display=encoder?renderWaveLinkDial(instance,waveState,readMeter):renderWaveLinkKey(instance,waveState,offlineMessage,readMeter);
  const signature=typeof display==='string'?display:JSON.stringify(display);
  if(lastDisplays.get(instance.context)===signature)return;
  lastDisplays.set(instance.context,signature);
  sendHostEvent('setTitle',instance.context,{title:'',target:0});
  const svg=encoder?Buffer.from(display.canvas.split(',')[1],'base64').toString('utf8'):display;
  const image=rasterizeWaveLinkSvg(svg);
  if(encoder)sendHostEvent('setFeedback',instance.context,{canvas:image});
  // OpenDeck's editor reads the state image, while physical encoder screens read feedback.
  sendHostEvent('setImage',instance.context,{image,target:0});
}
function renderAllControls() { for (const instance of contexts.values()) renderControl(instance);lighting?.updateMasterhubLighting(contexts,waveState,readMeter); }
function sendWaveLinkCatalog(context, action) {
  const state = waveState;
  sendHostEvent('sendToPropertyInspector', context, { event: 'waveLinkCatalog', connected: Boolean(state), error: state ? '' : offlineMessage,
    channels: state?.channels.map(({ id, name, mixes }) => ({ id, name, mixIds: mixes.map(mix => mix.id) })) || [],
    mixes: state?.mixes.map(({ id, name }) => ({ id, name })) || [],
    outputs: state?.outputDevices.flatMap(device => device.outputs.map(output => ({ id: output.id, deviceId: device.id, name: output.name || device.name }))) || [],
    inputs: state?.inputDevices.flatMap(device => device.inputs.map(input => ({ id: input.id, deviceId: device.id, name: input.name || device.name }))) || [],
  }, action);
}
async function refreshWaveLink() {
  if (polling || closing) return;
  polling = true;
  const revision=waveStateRevision;
  try { const state=await connection.readWaveLinkState();if(revision===waveStateRevision)waveState=state;offlineMessage = ''; }
  catch (error) { waveState = null; offlineMessage = error.message.includes('ENOENT') ? 'Start Wave Link 3' : 'Reconnecting to Wave Link'; }
  finally { polling = false; renderAllControls(); void meters.syncWaveLinkMeters(contexts,waveState).catch(error=>console.error('Wave Link meters: '+error.message)); }
}
function reportControlError(instance, error) {
  console.error(`${new Date().toISOString()} Wave Link action failed: ${error.message}`);
  sendHostEvent('showAlert', instance.context, {});
  sendHostEvent('sendToPropertyInspector', instance.context, { event: 'waveLinkError', message: error.message }, instance.action);
}
async function runControlGesture(instance, gesture) {
  try {
    waveState = await controls.performWaveLinkAction(actionType(instance.action), instance.settings, gesture);
    renderAllControls();
    if (instance.controller === 'Encoder' && /^mh-(0200|0202|0204)-/.test(instance.context) && !process.env.WAVELINK_PORT) {
      const target = resolveWaveLinkTarget(waveState, actionType(instance.action), instance.settings);
      publishDialReadout({ label: instance.settings.label || target.name, value: target.isMuted ? 'MUTED' : Math.round(target.level * 100),
        unit: target.isMuted ? '' : '%', detail: target.detail, color: getMasterhubReadoutColor(target) });
    }
  }
  catch (error) { reportControlError(instance, error); }
}
const dialMovements = new Map();
function queueDialMovement(instance, ticks) {
  if (!Number.isFinite(ticks) || ticks === 0) return;
  const pending = dialMovements.get(instance.context);
  if (pending) { pending.ticks += ticks; return; }
  const movement = { ticks };
  dialMovements.set(instance.context, movement);
  setTimeout(() => {
    dialMovements.delete(instance.context);
    void runControlGesture(instance, { kind: 'adjust', ticks: movement.ticks,
      snapFaderBottom: /^mh-0200-/.test(instance.context) });
  }, 35);
}
host.on('open', () => {
  host.send(JSON.stringify({ event: argumentsMap['-registerEvent'] || 'registerPlugin', uuid: argumentsMap['-pluginUUID'] }));
  console.log('Wave Link plugin registered with OpenDeck');
  void refreshWaveLink();
});
host.on('message', async bytes => {
  let event; try { event = JSON.parse(bytes.toString()); } catch { return; }
  const { context, action, payload = {} } = event;
  if (event.event === 'willDisappear') { absoluteFaders.forget(context);contexts.delete(context); lastDisplays.delete(context); return; }
  if (event.event === 'sendToPlugin') { await refreshWaveLink(); sendWaveLinkCatalog(context, action); return; }
  if (!action || !context) return;
  if (event.event === 'willAppear' || event.event === 'didReceiveSettings') {
    const instance = { context, action, settings: normalizeWaveLinkSettings(payload.settings || {}), controller: payload.controller || contexts.get(context)?.controller || 'Keypad' };
    contexts.set(context, instance);if(lighting?.config.absoluteFaders)absoluteFaders.register(instance);lastDisplays.delete(context); renderControl(instance); return;
  }
  const instance = contexts.get(context) || { context, action, settings: normalizeWaveLinkSettings(payload.settings || {}), controller: payload.controller || 'Keypad' };
  if (event.event === 'dialRotate') {if(lighting?.config.absoluteFaders&&MasterhubAbsoluteFaders.key(context))return;queueDialMovement(instance, Number(payload.ticks));}
  else if (event.event === 'keyDown' || event.event === 'dialDown' || event.event === 'touchTap') {
    const type = actionType(action);
    let operation = event.event === 'keyDown' ? (instance.settings.buttonOperation || 'toggle') : 'toggle';
    if(event.event==='keyDown' && instance.settings.actionStyle && instance.settings.actionStyle!=='Static' && ['up','down'].includes(operation)){
      const vertical=instance.settings.actionStyle.endsWith('Vertical'),second=instance.settings.faderPart==='second';
      operation=vertical?(second?'down':'up'):(second?'up':'down');
    }
    const gesture = operation === 'up' ? { kind: 'adjust', ticks: 1 } : operation === 'down' ? { kind: 'adjust', ticks: -1 }
      : operation === 'set' ? { kind: 'set', percent: instance.settings.percent ?? 50 } : { kind: operation };
    // Output selection always switches; dials are not used to select outputs accidentally.
    if (type === 'switchoutput' && event.event === 'dialRotate') return;
    await runControlGesture(instance, gesture);
  }
});
connection.on('disconnected', () => { waveState = null; offlineMessage = 'Reconnecting to Wave Link'; renderAllControls(); });
host.on('error', error => console.error(`OpenDeck connection failed: ${error.message}`));
host.on('close', () => { closing = true; clearInterval(pollTimer);clearTimeout(meterRenderTimer);lighting?.closeMasterhubLighting(); readoutBridge?.close(); connection.closeWaveLink(); process.exit(0); });
const pollTimer = setInterval(() => { if (contexts.size) void refreshWaveLink(); }, 1500);
