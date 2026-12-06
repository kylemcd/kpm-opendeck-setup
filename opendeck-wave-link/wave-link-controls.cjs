'use strict';
const clampLevel = value => Math.max(0, Math.min(1, value));

/** Translates the official inspector's Mute, Set and Adjust settings while retaining saved profiles. */
function normalizeWaveLinkSettings(settings) {
  if(!settings.actionSubtype)return settings;
  const buttonOperation=settings.actionSubtype==='Set'?'set':settings.actionSubtype==='Adjust'
    ? Number(settings.adjustValue)<0?'down':'up':settings.muteState || 'toggle';
  return {...settings,buttonOperation,percent:settings.setValue ?? settings.percent ?? 50,
    step:Math.abs(Number(settings.adjustValue ?? settings.step ?? 2)) || 1};
}

/** Resolves a configured control without silently selecting another audio device. */
function resolveWaveLinkTarget(state, type, settings) {
  const find = (items, id) => items.find(item => item.id === id);
  if (type === 'channel') {
    const channel = find(state.channels, settings.targetId);
    if (!channel) throw new Error('Wave Link control: choose a channel');
    if(settings.mixId==='all')return {...channel,channelId:channel.id,global:true,mixId:'all',mixImage:{name:'all'},detail:'All mixes'};
    const mix = find(state.mixes, settings.mixId);
    const entry = channel.mixes.find(item => item.id === settings.mixId);
    if (!mix || !entry) throw new Error('Wave Link control: channel is not routed to this mix');
    return { ...entry, name: channel.name, image:channel.image, mixImage:mix.image, detail: mix.name, channelId: channel.id, mixId: mix.id };
  }
  if (type === 'mix') {
    const mix = find(state.mixes, settings.targetId);
    if (!mix) throw new Error('Wave Link control: choose a mix');
    return { ...mix, detail: 'Mix volume' };
  }
  const devices = type === 'input' ? state.inputDevices : state.outputDevices;
  const device = type === 'output' && settings.subId === '__main__'
    ? find(devices,state.mainOutput?.outputDeviceId)
    : devices.find(item=>(type==='input'?item.inputs:item.outputs).some(child=>child.id===settings.subId)) || find(devices, settings.targetId);
  const children = type === 'input' ? device?.inputs : device?.outputs;
  const target = children?.find(item => item.id === (settings.subId === '__main__' ? state.mainOutput?.outputId : settings.subId));
  if (!device || !target) throw new Error(`Wave Link control: choose an ${type} device`);
  return { ...target, name: target.name || device.name, deviceId: device.id,
    level: type === 'input' ? target.gain?.value : target.level,
    detail: type === 'input' ? 'Input gain' : 'Output volume' };
}

/** Applies one volume or mute change using the Wave Link 3 request contracts. */
async function writeWaveLinkTarget(connection, type, target, change) {
  if(type==='channel'&&target.global)return connection.callWaveLink('setChannel',{id:target.channelId,...change});
  if (type === 'channel') return connection.callWaveLink('setChannel', {
    id: target.channelId, mixes: [{ id: target.mixId, ...change }],
  });
  if (type === 'mix') return connection.callWaveLink('setMix', { id: target.id, ...change });
  if (type === 'input') {
    const update = change.level === undefined ? change : { gain: { value: change.level } };
    return connection.callWaveLink('setInputDevice', { id: target.deviceId, inputs: [{ id: target.id, ...update }] });
  }
  return connection.callWaveLink('setOutputDevice', {
    outputDevice: { id: target.deviceId, outputs: [{ id: target.id, ...change }] },
  });
}

/** Serializes read-modify-write operations so quick dial movements don't lose increments. */
class WaveLinkControls {
  constructor(connection) { this.connection = connection; this.operationQueue = Promise.resolve(); }
  performWaveLinkAction(type, settings, gesture) {
    const execute = async () => {
      const state = await this.connection.readWaveLinkState();
      if (type === 'switchoutput') return this.switchWaveLinkOutput(state, settings);
      const target = resolveWaveLinkTarget(state, type, settings);
      let change;
      if (gesture.kind === 'toggle') change = { isMuted: !target.isMuted };
      else if (gesture.kind === 'mute') change = { isMuted: true };
      else if (gesture.kind === 'unmute') change = { isMuted: false };
      else {
        const step = Number(settings.step ?? 2);
        if (!Number.isFinite(step) || step <= 0 || step > 100) throw new Error('Wave Link control: step must be between 0 and 100');
        const level = gesture.kind === 'set' ? Number(gesture.percent) / 100
          : Number(target.level) + Number(gesture.ticks) * step / 100;
        if (!Number.isFinite(level)) throw new Error('Wave Link control: invalid volume');
        // The physical fader's relative ticks can leave a one-percent residue at its lower stop.
        // Apply the bottom dead band only while lowering a MasterHUB fader; keys and knobs retain 1%.
        const atFaderBottom = gesture.kind === 'adjust' && gesture.snapFaderBottom
          && Number(gesture.ticks) < 0 && level < 0.015;
        change = { level: atFaderBottom ? 0 : clampLevel(level) };
      }
      await writeWaveLinkTarget(this.connection, type, target, change);
      return this.connection.readWaveLinkState();
    };
    const operation = this.operationQueue.then(execute);
    this.operationQueue = operation.catch(() => {});
    return operation;
  }
  async switchWaveLinkOutput(state, settings) {
    const allowed = Array.isArray(settings.outputIds) ? settings.outputIds : [];
    const outputs = state.outputDevices.flatMap(device => device.outputs.map(output => ({ ...output, deviceId: device.id })));
    const candidates = allowed.map(id => outputs.find(output => output.id === id)).filter(Boolean);
    if (!candidates.length) throw new Error('Wave Link switch: choose at least one output');
    const mix = state.mixes.find(item => item.id === settings.mixId);
    if (!mix) throw new Error('Wave Link switch: choose a mix');
    const active = candidates.findIndex(output => output.id === state.mainOutput?.outputId);
    const target = candidates[(active + 1) % candidates.length];
    // Connect the destination before removing the old mix routes. Never modify other mixes.
    await this.connection.callWaveLink('setOutputDevice', {
      outputDevice: { id: target.deviceId, outputs: [{ id: target.id, mixId: mix.id }] },
    });
    await this.connection.callWaveLink('setOutputDevice', {
      mainOutput: { outputDeviceId: target.deviceId, outputId: target.id },
    });
    if (settings.exclusive !== false) {
      for (const output of outputs) {
        if (output.id !== target.id && output.mixId === mix.id) await this.connection.callWaveLink('setOutputDevice', {
          outputDevice: { id: output.deviceId, outputs: [{ id: output.id, mixId: '' }] },
        });
      }
    }
    return this.connection.readWaveLinkState();
  }
}
module.exports = { WaveLinkControls, resolveWaveLinkTarget, writeWaveLinkTarget, normalizeWaveLinkSettings };
