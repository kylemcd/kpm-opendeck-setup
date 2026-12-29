'use strict';
const fs = require('node:fs'),
  path = require('node:path');
module.exports = function updatePrograms(dir, controls) {
  const script = path.join(dir, 'program-catalog.cjs');
  const source = fs.readFileSync(script, 'utf8');
  if (!source.includes("process.env.APPDATA,'opendeck'")) throw Error('Unexpected Programs API');
  fs.writeFileSync(
    script,
    source.replace("process.env.APPDATA,'opendeck'", "process.env.APPDATA,'dev.hubdeck.app'"),
  );
  const file = path.join(dir, 'program-catalog.local.json');
  if (!fs.existsSync(file)) return;
  const catalog = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const b of Object.values(controls)) {
    if (b.action !== 'com.kylemcd.programs/com.kylemcd.programs.application') continue;
    const entry = catalog.programs.find((e) => e.id === b.params.programId);
    if (!entry) continue;
    entry.settings = b.params;
    if (b.look.image) entry.icon = b.look.image;
    delete entry.iconPath;
  }
  fs.writeFileSync(file, JSON.stringify(catalog, null, 2));
};
