'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { dial, hubManifest, checkPlugin, upgradeKnob } = require('./simkit.cjs');
const control = 'net.simkit.streamdeck/net.simkit.streamdeck.control';

test('prepare the native host without changing the OpenDeck manifest', () => {
  const source = {
    CodePathWin: 'bin/simkit-runtime.exe',
    Nodejs: { Version: '20' },
    Actions: [{ UUID: 'net.simkit.streamdeck.dial', Controllers: ['Encoder'] }],
  };
  const output = hubManifest(source);
  assert.equal(source.Nodejs.Version, '20');
  assert.equal(output.Nodejs, undefined);
  assert.deepEqual(hubManifest(output), output);
  assert.throws(() => checkPlugin(source), /HubDeck integration/);
  assert.throws(() => hubManifest({ ...source, Actions: [] }), /Dial action/);
});

test('legacy brightness and FFB knobs get relative steps and safe press defaults', () => {
  const light = { action: control, params: { action: 'lighting.brightness', brightnessOperation: 'set', value: 90 } };
  upgradeKnob(light);
  assert.equal(light.action, dial);
  assert.equal(light.params.value, 5);
  assert.equal(light.params.brightnessOperation, 'increase');
  assert.equal(light.params.dialPress, 'action');
  const ffb = { action: control, params: { action: 'iracing.ffb-increase', simhubReverseRole: 'FFB Decrease' } };
  upgradeKnob(ffb);
  assert.equal(ffb.action, dial);
  assert.equal(ffb.params.dialPress, 'readout');
  assert.equal(ffb.params.ffbReadout, 'strength');
  assert.equal(ffb.params.simhubReverseRole, 'FFB Decrease');
});

test('leave configured dials and unrelated actions alone', () => {
  for (const binding of [
    { action: dial, params: { action: 'lighting.brightness', value: 2, dialTimeout: 7 } },
    { action: control, params: { action: 'dashboard.page' } },
  ]) {
    const before = structuredClone(binding);
    upgradeKnob(binding);
    assert.deepEqual(binding, before);
  }
});
