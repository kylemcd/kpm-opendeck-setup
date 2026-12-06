const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { publishDialReadout } = require('./masterhub-dial-osd.cjs');
const { createFfbDialFeedback } = require('./simkit-ffb-dial-osd.cjs');

test('reported percentages fill the native screen and expire three seconds after the latest adjustment', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'masterhub-osd-')), 'readout.json');
  const first = publishDialReadout({ label: 'Music', value: 73, unit: '%' }, { file, now: () => 1000 });
  const png = Buffer.from(first.image.split(',')[1], 'base64');
  assert.equal(png.readUInt32BE(16), 240); assert.equal(png.readUInt32BE(20), 240);
  assert.equal(first.expiresAt, 4000);
  publishDialReadout({ label: 'Music', value: 61, unit: '%' }, { file, now: () => 2800 });
  const latest = JSON.parse(fs.readFileSync(file));
  assert.equal(latest.value, 61); assert.equal(latest.unit, '%'); assert.equal(latest.expiresAt, 5800);
});
test('FFB follows confirmed telemetry, ignores unrelated updates, and stops after the gesture window', () => {
  const readouts = []; let clock = 1000;
  const feedback = createFfbDialFeedback(value => readouts.push(value), () => clock);
  feedback.observe({ connected: true, maxForceNm: 40 }); assert.equal(readouts.length, 0);
  feedback.begin({ connected: true, maxForceNm: 40 });
  clock = 1200; feedback.observe({ connected: true, maxForceNm: 39 }); feedback.observe({ connected: true, maxForceNm: 39 });
  assert.deepEqual(readouts.map(r => [r.value, r.unit]), [['40.0', 'Nm'], ['39.0', 'Nm']]);
  clock = 4000; feedback.observe({ connected: true, maxForceNm: 38 }); assert.equal(readouts.length, 2);
});
test('offline FFB never invents a value or reports an offline rejection as a setup error', () => {
  const readouts = []; const feedback = createFfbDialFeedback(value => readouts.push(value), () => 1000);
  feedback.begin({ connected: false, maxForceNm: null }); feedback.failure();
  assert.deepEqual(readouts.map(r => r.value), ['NO SIM']);
});
