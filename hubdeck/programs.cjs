'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { ProgramCatalog } = require('../opendeck-xl-migration/programs-plugin/program-catalog.cjs');

// Use the catalog only at conversion time. HubDeck launches the app itself.
module.exports = function programLauncher(directory, out, resolveProgram, indicators, zenExe) {
  const catalog = new ProgramCatalog({ directory });
  return (params, look) => {
    if (zenExe && params.executable && path.basename(params.executable).toLowerCase() === 'firefox.exe'
        && !params.arguments?.length && fs.existsSync(zenExe)) {
      const iconPath = path.join(path.dirname(zenExe), 'browser', 'VisualElements', 'VisualElements_150.png');
      params = { name: 'Zen', programId: 'program:zen', executable: zenExe };
      catalog.entries.set(params.programId, { iconPath });
      look = { ...look, image: catalog.image(params) };
    }
    const shortcut = /\.lnk$/i.test(params.source) && fs.existsSync(params.source);
    const store = params.appId?.includes('!');
    if (params.arguments?.length && !shortcut) throw Error('Provide a shortcut for ' + params.name);
    const exe = params.executable && resolveProgram(params.executable);
    const target = store ? 'shell:AppsFolder\\' + params.appId : shortcut ? params.source : exe;
    if (!target) throw Error('Missing launch target for ' + params.name);
    // Prefer the actual app over its launcher (for example SimPro Manager).
    const processes = params.processPaths?.length ? params.processPaths : [exe];
    indicators[target] = [...new Set(processes.filter(Boolean).map((file) => path.basename(file)))];

    const entry = catalog.entries.get(params.programId);
    if (store && entry?.iconPath && exe && look.image?.startsWith('data:image/svg+xml')) {
      // Store updates change the package folder while keeping the logo filename.
      const logo = path.join(path.dirname(exe), '..', 'assets', path.basename(entry.iconPath));
      if (fs.existsSync(logo)) {
        catalog.entries.set(entry.id, { ...entry, icon: '', iconPath: logo });
        look.image = catalog.image(params);
      }
    }
    const uri = look.image || catalog.image(params);
    const match = /^data:image\/(png|svg\+xml|jpeg);base64,(.+)$/.exec(uri);
    if (!match) throw Error('Missing icon for ' + params.name);
    const bytes = Buffer.from(match[2], 'base64');
    if (!bytes.length || bytes.toString('base64') !== match[2]) throw Error('Invalid icon for ' + params.name);
    const ext = { png: 'png', 'svg+xml': 'svg', jpeg: 'jpg' }[match[1]];
    const name = createHash('sha256').update(bytes).digest('hex').slice(0, 24) + '.' + ext;
    fs.mkdirSync(path.join(out, 'images'), { recursive: true });
    fs.writeFileSync(path.join(out, 'images', name), bytes);
    return { action: 'core.launch', params: { target }, look: { ...look, image: name, fit: 'fill' } };
  };
};
