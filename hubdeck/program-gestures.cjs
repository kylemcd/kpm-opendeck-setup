'use strict';
const path = require('node:path');
const assert = require('node:assert/strict');

module.exports = function doublePress(controls, indicators, hub) {
  const bindings = {};
  for (let i = 0; i < 15; i++) {
    const id = 'rd05/keys.' + i;
    const key = controls[id];
    assert.equal(key.action, i ? 'core.launch' : 'net.simkit.streamdeck/net.simkit.streamdeck.application');
    const target = i ? key.params.target : 'simkit';
    // The first process is the main app. Extra indicator names can be helpers.
    const exe = indicators[target]?.[0];
    assert.match(exe, /^[a-z0-9][a-z0-9 ._()-]*\.exe$/i);
    bindings[id + ':double'] = {
      action: 'core.run',
      params: { command: path.join(hub, 'helpers', 'close-program.ps1'), args: '"' + exe + '"', window: 'hidden' },
      look: {},
    };
  }
  return bindings;
};
