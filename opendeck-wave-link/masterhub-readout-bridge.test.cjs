const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startMasterhubReadoutBridge } = require('./masterhub-readout-bridge.cjs');
const { publishDialReadout } = require('./masterhub-dial-osd.cjs');

test('only authenticated local music packets produce a bounded native dial image', async t => {
  const key = 'ab'.repeat(32), file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'masterhub-bridge-')), 'readout.json');
  const server = await startMasterhubReadoutBridge({ port: 0, key }, (packet, options) => publishDialReadout(packet, { ...options, file }));
  t.after(() => { server.closeAllConnections(); server.close(); });
  assert.equal(server.address().address, '127.0.0.1');
  const url = `http://127.0.0.1:${server.address().port}/music`;
  const send = (packet, auth = key, origin) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Masterhub-Readout': auth, ...(origin ? { Origin: origin } : {}) }, body: JSON.stringify(packet) });
  const valid = { operation: 'next', detail: 'Song title', expiresAt: Date.now() + 2000 };
  assert.equal((await send(valid, 'wrong')).status, 403); assert.equal(fs.existsSync(file), false);
  assert.equal((await send(valid, key, 'https://unrelated.example')).status, 403);
  assert.equal((await send({ ...valid, operation: 'arbitrary-command' })).status, 400);
  assert.equal((await send({ ...valid, expiresAt: Date.now() - 1 })).status, 400);
  assert.equal((await send({ ...valid, expiresAt: Date.now() + 9000 })).status, 400);
  assert.equal((await send({ ...valid, artwork: 'https://example.com/cover.png' })).status, 400);
  assert.equal((await send(valid, key, 'http://127.0.0.1:57118')).status, 202);
  const saved = JSON.parse(fs.readFileSync(file));
  assert.equal(saved.label, 'Music'); assert.equal(saved.value, 'NEXT'); assert.ok(saved.expiresAt <= valid.expiresAt + 10);
  const png = Buffer.from(saved.image.split(',')[1], 'base64'); assert.equal(png.readUInt32BE(16), 240);
});
