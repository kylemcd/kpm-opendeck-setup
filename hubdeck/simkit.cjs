'use strict';
const assert = require('node:assert/strict');
const id = 'net.simkit.streamdeck';
const folder = id + '.sdPlugin';
const dial = id + '/' + id + '.dial';

function checkPlugin(manifest) {
  assert(
    manifest.Actions.some((a) => a.UUID === id + '.dial' && a.Controllers?.includes('Encoder')),
    'Update the official Sim Kit plugin to a version with the Dial action (0.2.73.0 or later)',
  );
  assert.equal(manifest.CodePathWin, 'bin/simkit-runtime.exe', 'Expected the native Windows runtime');
  assert(!manifest.Nodejs, 'Update the HubDeck integration in Sim Kit before migrating');
}

// Match the official HubDeck package. HubDeck 1.0.1 would launch the Windows EXE with Node.
function hubManifest({ Nodejs, ...manifest }) {
  checkPlugin(manifest);
  return manifest;
}

function upgradeKnob(binding) {
  const p = binding.params;
  if (binding.action !== id + '/' + id + '.control') return;
  if (p.action === 'lighting.brightness') {
    Object.assign(p, { brightnessOperation: 'increase', value: 5, dialPress: 'action' });
  } else if (p.action === 'iracing.ffb-increase') {
    Object.assign(p, { ffbReadout: 'strength', dialPress: 'readout' });
  } else return;
  binding.action = dial;
  Object.assign(p, { dialScreen: 'all', dialTimeout: 3, dialSteps: 1, dialReverse: false, dialHold: 'none' });
}

module.exports = { folder, dial, checkPlugin, hubManifest, upgradeKnob };
