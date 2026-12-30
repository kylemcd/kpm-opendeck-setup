'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const launcher = require('./programs.cjs');

test('native browser launcher keeps icon, process and target in sync with Zen availability', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-programs-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const zen = path.join(dir, 'zen.exe');
  const params = { name: 'Firefox', executable: path.join(dir, 'firefox.exe') };
  const look = { image: 'data:image/svg+xml;base64,' + Buffer.from('<svg>Firefox</svg>').toString('base64') };
  const indicators = {};
  const convert = launcher(dir, dir, (x) => x, indicators, zen);
  const original = convert(params, look);
  assert.equal(original.params.target, params.executable);
  assert.deepEqual(indicators[params.executable], ['firefox.exe']);
  fs.writeFileSync(zen, '');
  const browser = convert(params, look);
  assert.equal(browser.action, 'core.launch');
  assert.equal(browser.params.target, zen);
  assert.deepEqual(indicators[zen], ['zen.exe']);
  const image = fs.readFileSync(path.join(dir, 'images', browser.look.image), 'utf8');
  assert.match(image, />Zen</);
  assert.doesNotMatch(image, /Firefox/);
});
