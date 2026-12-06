const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createLightingDialFeedback } = require('./simkit-lighting-dial-osd.cjs');

test('lighting readout uses the selected device, ignores other lights, and expires after the gesture', () => {
  const packets = []; let clock = 1000;
  const feedback = createLightingDialFeedback(packet => packets.push(packet), () => clock);
  const state = { lightingProfiles: [{ id: 'main', name: 'Main', brightness: 100, devices: [{ id: 'desk', name: 'Desk Area', brightness: 20 }, { id: 'lamp', name: 'Lamp', brightness: 80 }] }] };
  feedback.observe(state); assert.equal(packets.length, 0);
  feedback.begin(state, { lightingProfileId: 'main', lightingDeviceId: 'desk' });
  state.lightingProfiles[0].devices[1].brightness = 50; feedback.observe(state);
  state.lightingProfiles[0].devices[0].brightness = 25; feedback.observe(state);
  state.lightingProfiles[0].devices[0].brightness = 0; feedback.observe(state);
  assert.deepEqual(packets.map(p => [p.value, p.unit, p.detail]), [[20, '%', 'Desk Area'], [25, '%', 'Desk Area'], [0, '%', 'Desk Area']]);
  clock = 4000; state.lightingProfiles[0].devices[0].brightness = 30; feedback.observe(state);
  assert.equal(packets.length, 3);
});

test('profile lighting and missing targets never substitute a different device brightness', () => {
  const packets = [];
  const feedback = createLightingDialFeedback(packet => packets.push(packet), () => 1000);
  const state = { lightingProfiles: [{ id: 'main', name: 'Main', brightness: 60, devices: [{ id: 'desk', brightness: 20 }] }] };
  feedback.begin(state, { lightingProfileId: 'main', lightingDeviceId: '' });
  feedback.begin(state, { lightingProfileId: 'main', lightingDeviceId: 'removed' });
  assert.deepEqual(packets.map(p => [p.value, p.unit]), [[60, '%'], ['OFFLINE', '']]);
  feedback.failure(); assert.equal(packets.at(-1).value, 'CHECK SETUP');
  feedback.observe(state); assert.equal(packets.length, 3);
});

test('a lighting power press reports confirmed ON or OFF rather than a guessed toggle result', () => {
  const packets = [];
  const feedback = createLightingDialFeedback(packet => packets.push(packet), () => 1000);
  const state = { lightingProfiles: [{ id: 'main', name: 'Main', brightness: 20, devices: [] }] };
  feedback.begin(state, { lightingProfileId: 'main', lightingDeviceId: '' }, 'power');
  state.lightingProfiles[0].brightness = 0; feedback.observe(state);
  state.lightingProfiles[0].brightness = 20; feedback.observe(state);
  assert.deepEqual(packets.map(p => [p.value, p.unit]), [['ON', '20%'], ['OFF', ''], ['ON', '20%']]);
});
