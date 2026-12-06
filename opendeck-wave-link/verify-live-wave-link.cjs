'use strict';
const assert = require('node:assert/strict');
const { WaveLinkConnection } = require('./wave-link-client.cjs');
const { resolveWaveLinkTarget, writeWaveLinkTarget } = require('./wave-link-controls.cjs');
(async () => {
  const client = new WaveLinkConnection();
  try {
    const before = await client.readWaveLinkState();
    console.log(JSON.stringify({ application: client.applicationInfo,
      channels: before.channels.map(item => ({ name: item.name, mixes: item.mixes.map(mix => ({ id: mix.id, level: mix.level })) })),
      mixes: before.mixes.map(item => ({ name: item.name, level: item.level })),
      outputs: before.outputDevices.map(item => item.name) }, null, 2));
    if (!process.argv.includes('--write-current-values')) return;
    const channel = before.channels[0], mix = before.mixes[0];
    const channelTarget = resolveWaveLinkTarget(before, 'channel', { targetId: channel.id, mixId: channel.mixes[0].id });
    await writeWaveLinkTarget(client, 'channel', channelTarget, { level: channelTarget.level });
    await writeWaveLinkTarget(client, 'channel', channelTarget, { isMuted: channelTarget.isMuted });
    await writeWaveLinkTarget(client, 'mix', mix, { level: mix.level });
    await writeWaveLinkTarget(client, 'mix', mix, { isMuted: mix.isMuted });
    const mainDevice = before.outputDevices.find(item => item.id === before.mainOutput.outputDeviceId);
    const main = mainDevice.outputs.find(item => item.id === before.mainOutput.outputId);
    await writeWaveLinkTarget(client, 'output', { ...main, deviceId: mainDevice.id }, { level: main.level });
    await writeWaveLinkTarget(client, 'output', { ...main, deviceId: mainDevice.id }, { isMuted: main.isMuted });
    await client.callWaveLink('setOutputDevice', { outputDevice: { id: mainDevice.id, outputs: [{ id: main.id, mixId: main.mixId }] } });
    await client.callWaveLink('setOutputDevice', { mainOutput: before.mainOutput });
    const after = await client.readWaveLinkState();
    const clean = state => ({ channels: state.channels.map(({ image, ...item }) => item), mixes: state.mixes,
      outputs: state.outputDevices, inputs: state.inputDevices, main: state.mainOutput });
    assert.deepEqual(clean(after), clean(before));
    console.log('PASS: live channel, mix, output volume/mute and routing requests accepted; all audio settings unchanged.');
  } finally { client.closeWaveLink(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
