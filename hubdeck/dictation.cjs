'use strict';
// The Elgato SDK uses its legacy settings transport with HubDeck's 6.9 host.
const fs = require('node:fs'),
  path = require('node:path');
const dir = process.argv[2],
  dest = process.argv[3];
if (!dir || !dest || fs.existsSync(dest)) throw Error('Supply source plugin and a new private destination');
const src = path.join(dir, 'bin', 'plugin.js');
const code = fs.readFileSync(src, 'utf8');
const anchor = '  await streamDeck.connect();';
if (!code.includes('set useLegacySettingsBehavior(') || !code.includes(anchor))
  throw Error('Check the dictation SDK version');
fs.cpSync(dir, dest, { recursive: true, filter: (f) => path.basename(f) !== 'logs' });
fs.writeFileSync(
  path.join(dest, 'bin', 'plugin.js'),
  code.replace(anchor, '  streamDeck.settings.useLegacySettingsBehavior = true;\n' + anchor),
);
