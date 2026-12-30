'use strict';
const simkit = require('./simkit.cjs');
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const root = process.argv[2] || path.join(process.env.APPDATA, 'dev.hubdeck.app');
const load = (f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const p = load('profiles/racing-desk-masterhub.json'),
  b = p.controls,
  dial = b.dial.params;
const pages = new Set(['', ...p.pages.map((x) => x.id)]);
const canvases = load('racing-canvases.json');
assert.equal(pages.size, 10);
assert.equal(dial.dialPages.length, 6);
for (const id of pages) {
  assert.ok(dial.dialPages.includes(dial.parents[id]));
  assert.match(canvases[id], /^data:image\/png;base64,/);
}
const keys = Object.keys(b).filter((k) => k.includes('keys.'));
assert.equal(keys.length, 134);
assert.equal(Object.keys(b).length, 145);
const actions = new Set();
function verify(binding) {
  const { action, params } = binding;
  if (action === 'core.multi') {
    assert.ok(params.steps.length);
    params.steps.forEach(verify);
    return;
  }
  if (action === 'core.page') {
    assert.ok(pages.has(params.page));
    return;
  }
  if (action === 'core.launch') {
    assert.ok(/^(https?:|shell:AppsFolder\\.+!)/i.test(params.target) || fs.existsSync(params.target), 'Missing local app');
    return;
  }
  const [plugin, uuid] = action.split('/');
  const manifest = load('plugins/' + plugin + '.sdPlugin/manifest.json');
  assert.ok(
    manifest.Actions.some((a) => a.UUID === uuid),
    action,
  );
  actions.add(plugin);
}
Object.values(b).forEach(verify);
assert.equal(actions.size, 10);
assert.equal(b['rd05/keys.0'].action, 'net.simkit.streamdeck/net.simkit.streamdeck.application');
const indicators = load('racing-programs.json');
assert.deepEqual(indicators.simkit, ['KPM Sim Kit.exe']);
for (let i = 1; i < 15; i++) {
  const key = b['rd05/keys.' + i];
  assert.equal(key.action, 'core.launch');
  assert.ok(indicators[key.params.target]?.length, 'Missing running indicator for key ' + i);
  assert.match(key.look.image, /^[a-z0-9]+\.(png|svg|jpg)$/i);
  assert.ok(fs.statSync(path.join(root, 'images', key.look.image)).size);
}
const plugin = 'plugins/' + simkit.folder;
const manifest = load(plugin + '/manifest.json');
simkit.checkPlugin(manifest);
assert.ok(fs.existsSync(path.join(root, plugin, manifest.CodePathWin)));
for (const index of [0, 2]) {
  const knob = b['knobs.' + index];
  assert.equal(knob.action, simkit.dial);
  assert.equal(knob.params.pageDialReadout, false);
}
assert.equal(b['knobs.0'].params.action, 'lighting.brightness');
assert.equal(b['knobs.0'].params.dialPress, 'action');
assert.equal(b['knobs.2'].params.action, 'iracing.ffb-increase');
assert.equal(b['knobs.2'].params.ffbReadout, 'strength');
assert.equal(b['knobs.2'].params.simhubRole, 'FFB Increase');
assert.equal(b['knobs.0'].params.brightnessOperation, 'increase');
assert.equal(b['knobs.0'].params.value, 5);
assert.equal(b['knobs.2'].params.dialPress, 'readout');
assert.equal(b['knobs.2'].params.simhubReverseRole, 'FFB Decrease');
for (const [type, count] of [
  ['knobs', 3],
  ['rollers', 2],
  ['faders', 5],
])
  for (let n = 0; n < count; n++) assert.ok(b[type + '.' + n]);
console.log('Checked 10 pages, 134 keys, 14 native app icons, 11 module controls, 10 plugins and all multi-action steps.');
