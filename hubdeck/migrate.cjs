'use strict';
const simkit = require('./simkit.cjs');
// Read an installed OpenDeck layout. Output contains private settings, never put it in Git.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const join = path.join,
  read = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));
const od = join(process.env.APPDATA, 'opendeck'),
  hub = join(process.env.APPDATA, 'dev.hubdeck.app');
const out = path.resolve(process.argv[2] || '.');
assert(process.argv[2] && !fs.existsSync(out), 'Supply a new private staging directory');
assert(
  !out.toLowerCase().startsWith(path.resolve(__dirname, '..').toLowerCase()),
  'Stage outside the source repository',
);
const write = (file, obj) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(obj, null, 2) + '\n');
};
const profiles = join(od, 'profiles');
function device(prefix, profile) {
  const candidates = fs
    .readdirSync(profiles)
    .filter((d) => d.startsWith(prefix) && fs.existsSync(join(profiles, d, profile)));
  assert.equal(candidates.length, 1, 'Expected one ' + prefix + ' device with ' + profile);
  return candidates[0];
}
const keypad = device('mh-01fe-', 'Racing Desk');
function sliders(prefix, profile = 'Wave Link.json') {
  return read(join(profiles, device(prefix, profile), profile)).sliders;
}
const dial = sliders('mh-0206-', 'Racing Desk/Page Selector.json')[0].settings;
const folder = join(profiles, keypad, 'Racing Desk');
const names = fs
  .readdirSync(folder)
  .filter((n) => n.endsWith('.json'))
  .sort()
  .map((n) => 'Racing Desk/' + n.slice(0, -5));
const ordered = [...dial.pages, ...names.filter((n) => !dial.pages.includes(n))];
assert.equal(ordered[0], dial.home);
const ids = new Map(ordered.map((n, i) => [n, i ? 'rd' + n.split('/')[1].slice(0, 2) : '']));
function pageId(n) {
  assert(ids.has(n), 'Missing page ' + n);
  return ids.get(n);
}
const profile = {
  version: 1,
  id: 'racing-desk-masterhub',
  name: 'Racing Desk',
  apps: [],
  controls: {},
  pages: ordered.slice(1).map((n) => ({ id: pageId(n), name: n.split('/')[1].replace(/^\d+ /, '') })),
};
const controls = profile.controls,
  plugins = new Set(),
  parents = {};
for (const n of ordered) {
  const parent = dial.parents[n] || dial.home;
  parents[pageId(n)] = pageId(parent);
}
controls.dial = {
  action: 'core.nextPage',
  params: { dialPages: dial.pages.map(pageId), parents },
  look: {},
};
const currentApps = process.argv[3] && !process.argv[3].startsWith('--') ? read(process.argv[3]) : {};
function resolveProgram(target) {
  const base = path.basename(target);
  if (base === 'KPM Sim Kit.exe')
    target = join(process.env.LOCALAPPDATA, 'Programs', 'KPM Sim Kit', 'Current', base);
  if (!fs.existsSync(target) && currentApps[base]) target = currentApps[base];
  if (!fs.existsSync(target)) console.warn('Check local app:', base);
  return target;
}
const indicators = { simkit: ['KPM Sim Kit.exe'] };
function pluginSource(plugin) {
  const source = join(od, 'plugins', plugin);
  if (plugin === simkit.folder && !fs.existsSync(join(source, 'manifest.json')))
    return join(hub, 'plugins', plugin);
  return source;
}
const launchProgram = require('./programs.cjs')(
  join(od, 'plugins', 'com.kylemcd.programs.sdPlugin'), out, resolveProgram, indicators,
  currentApps['zen.exe'] || (process.env.ProgramFiles && join(process.env.ProgramFiles, 'Zen Browser', 'zen.exe')),
);
function convert(key, look = {}) {
  const uuid = key.action.uuid,
    params = structuredClone(key.settings || {});
  const native = (action, params) => ({ action, params, look });
  if (uuid.endsWith('.switchprofile') || uuid === 'com.kylemcd.racepredictions.back')
    return native('core.page', { page: pageId(params.profile || dial.home) });
  if (uuid.endsWith('.openurl')) return native('core.launch', { target: params.url });
  if (uuid.endsWith('.runcommand')) {
    const m = /^start "" "([^"]+)"$/i.exec(params.up);
    assert(m && !params.down, 'Only direct program launches are supported');
    let target = resolveProgram(m[1]);
    if (path.basename(target) === 'RdpToggle.exe') {
      fs.mkdirSync(join(out, 'helpers'), { recursive: true });
      fs.copyFileSync(target, join(out, 'helpers', 'RdpToggle.exe'));
      target = join(hub, 'helpers', 'RdpToggle.exe');
    }
    return native('core.launch', { target });
  }
  if (uuid === 'opendeck.multiaction')
    return native('core.multi', {
      steps: key.children.map((k, i) => {
        const { action, params } = convert(k);
        return { action, params, delay: i ? 200 : 0 };
      }),
    });
  if (uuid === 'com.kylemcd.programs.application') return launchProgram(params, look);
  const plugin = key.action.plugin;
  assert(/^[\w.-]+\.sdPlugin$/.test(plugin));
  plugins.add(plugin);
  const manifest = read(join(pluginSource(plugin), 'manifest.json'));
  assert(
    manifest.Actions.some((a) => a.UUID === uuid),
    'Unknown ' + uuid,
  );
  return native((manifest.UUID || plugin.slice(0, -9)) + '/' + uuid, params);
}
function picture(n, k) {
  const state = k.states?.[0] || {},
    look = {};
  const label = state.text_override || state.text;
  if (label && state.show !== false) look.label = label;
  // The action image can contain damaged base64 or another program's icon.
  // Read each Programs key's own rendered file instead.
  const program = k.action.uuid === 'com.kylemcd.programs.application';
  const file = state.image_override || (program ? state.image : k.action.states?.[0]?.image || state.image);
  if (file?.startsWith('data:image/')) look.image = file;
  else if (file) {
    const src = file.includes('/') ? join(od, file) : join(od, 'images', keypad, n, k.context, file);
    if (fs.existsSync(src) && /\.(png|jpe?g|svg)$/i.test(src)) {
      const type = /svg$/i.test(src) ? 'svg+xml' : /png$/i.test(src) ? 'png' : 'jpeg';
      look.image = 'data:image/' + type + ';base64,' + fs.readFileSync(src).toString('base64');
    }
  }
  if (look.image) look.fit = 'fill';
  if (k.action.uuid === 'opendeck.multiaction' && !look.image) {
    look.label = label;
    look.icon = 'layers';
  }
  return look;
}
for (const name of ordered) {
  const page = read(join(profiles, keypad, name + '.json'));
  page.keys.forEach((key, i) => {
    if (!key?.action) return;
    assert.equal(key.context, 'Keypad.' + i + '.0');
    const id = (pageId(name) ? pageId(name) + '/' : '') + 'keys.' + i;
    controls[id] = convert(key, picture(name, key));
  });
}
require('./program-tiles.cjs')(controls, indicators, out, currentApps.hubDeckIcon);
const wave = 'com.kylemcd.wavelink.sdPlugin';
const lights = read(join(od, 'plugins', wave, 'masterhub-lighting.json'));
function hex(rgb) {
  return '#' + rgb.map((c) => c.toString(16).padStart(2, '0')).join('');
}
for (const [kind, prefix] of [
  ['knobs', 'mh-0202-'],
  ['faders', 'mh-0200-'],
  ['rollers', 'mh-0204-'],
]) {
  const dev = device(prefix, 'Wave Link.json');
  sliders(prefix).forEach((s, i) => {
    const rgb = lights.fixedLights[dev + '/' + i] || lights.channelColors[s.settings.targetId];
    const color = rgb || [220, 220, 220];
    const scale = kind === 'faders' ? 255 / Math.max(1, ...color) : 1;
    const look = kind === 'rollers' ? {} : { led: hex(color.map((v) => Math.round(v * scale))) };
    const b = convert(s, look);
    if (kind === 'knobs') simkit.upgradeKnob(b);
    if (b.action === simkit.dial || b.params.pageDialReadout) b.params.pageDialReadout = false;
    controls[kind + '.' + i] = b;
  });
}
const canvases = require('./page-icons.cjs')(read(join(pluginSource(simkit.folder), 'artwork.json')));
write(join(out, 'racing-canvases.json'), canvases);
write(join(out, 'racing-programs.json'), indicators);
for (const plugin of plugins) {
  const dest = join(out, 'plugins', plugin),
    src = pluginSource(plugin);
  if (process.argv.includes('--standalone') || !fs.existsSync(join(hub, 'plugins', plugin))) {
    if (plugin !== 'com.kylemcd.dictation-to-linear.sdPlugin')
      fs.cpSync(src, dest, {
        recursive: true,
        filter: (f) => !f.endsWith('.log') && !f.endsWith('lighting-status.json'),
      });
    if (plugin === 'com.kylemcd.dictation-to-linear.sdPlugin') {
      require('node:child_process').execFileSync(process.execPath, [
        join(__dirname, 'dictation.cjs'),
        src,
        dest,
      ]);
    }
    if (plugin === simkit.folder) {
      const file = join(dest, 'manifest.json');
      write(file, simkit.hubManifest(read(file)));
    }
    if (plugin === wave) require('./wave-link.cjs')(dest);
    if (plugin === 'com.barraider.windowsmover.sdPlugin') {
      const mf = join(dest, 'manifest.json'),
        m = read(mf);
      if (!m.CodePath.endsWith('.exe') && fs.existsSync(join(dest, m.CodePath + '.exe')))
        m.CodePathWin = m.CodePath + '.exe';
      write(mf, m);
    }
  }
  if (plugin === simkit.folder) {
    const dir = fs.existsSync(dest) ? dest : join(hub, 'plugins', plugin);
    const m = read(join(dir, 'manifest.json'));
    simkit.checkPlugin(m);
    assert(fs.existsSync(join(dir, m.CodePathWin)), 'Missing Sim Kit runtime');
    continue; // HubDeck manages its own Sim Kit connection.
  }
  const settings = join(od, 'settings', plugin + '.json'),
    rel = join('plugin-settings', plugin.slice(0, -9) + '.json');
  if (fs.existsSync(settings) && (process.argv.includes('--standalone') || !fs.existsSync(join(hub, rel))))
    write(join(out, rel), read(settings));
}
Object.assign(controls, require('./program-gestures.cjs')(controls, indicators, hub));
fs.mkdirSync(join(out, 'helpers'), { recursive: true });
fs.copyFileSync(join(__dirname, 'close-program.ps1'), join(out, 'helpers', 'close-program.ps1'));
write(join(out, 'profiles', profile.id + '.json'), profile);
console.log({
  pages: ordered.length,
  keys: Object.keys(controls).filter((x) => /keys\.\d+$/.test(x)).length,
  controls: Object.keys(controls).length,
  plugins: [...plugins],
});
