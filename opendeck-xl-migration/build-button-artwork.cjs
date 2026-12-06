const fs = require('node:fs');
const path = require('node:path');
const { Resvg } = require('../opendeck-wave-link/node_modules/@resvg/resvg-js');
const root = path.join(__dirname, 'button-artwork');
const family = path.join(root, 'window-layouts');
const out = path.join(root, 'rendered');
fs.mkdirSync(out, { recursive: true });
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const slug = value => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const glyphs = {
  left: '<rect x="3" y="5" width="4.5" height="11" rx=".7" fill="var(--icon-accent)"/>',
  center: '<rect x="7.5" y="5" width="9" height="11" rx=".7" fill="var(--icon-accent)"/>',
  right: '<rect x="16.5" y="5" width="4.5" height="11" rx=".7" fill="var(--icon-accent)"/>',
  desk: '<g fill="var(--icon-accent)"><rect x="3" y="5" width="4.5" height="11" rx=".7"/><rect x="8.5" y="5" width="7" height="11" rx=".7" opacity=".55"/><rect x="16.5" y="5" width="4.5" height="11" rx=".7"/></g>',
  upper: '<rect x="5" y="2" width="14" height="8" rx="1.2" fill="var(--icon-accent)"/><rect x="5" y="14" width="14" height="8" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M12 13v-2m-2 1 2-2 2 2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>'
};
const intents = {
  left: ['Move the active window into the left quarter.', 'Left quarter filled inside a monitor'],
  center: ['Move the active window into the center half.', 'Center half filled inside a monitor'],
  right: ['Move the active window into the right quarter.', 'Right quarter filled inside a monitor'],
  desk: ['Arrange Plexamp, iRacing and OBS across the main display.', 'Three distinct window regions inside a monitor'],
  upper: ['Maximize ChatGPT on the upper display.', 'Two vertically stacked displays with the upper display filled']
};
const manifest = JSON.parse(fs.readFileSync(path.join(family, 'iconset.json')));
manifest.designVersion = '0.1.0';
manifest.style = { viewBox: [0, 0, 24, 24], mode: 'duotone', strokeWidth: 1.5, linecap: 'round', linejoin: 'round', cornerRadius: 1.2, padding: 1, minGap: 1, colorMode: 'duotone' };
manifest.preview = { sizes: [48, 72, 96], background: '#141820', color: '#e6eaf0', accent: '#63b3ff' };
const previousIcons = new Map(manifest.icons.map(icon => [icon.name, icon]));
manifest.icons = [];
for (const [name, content] of Object.entries(glyphs)) {
  const monitor = name === 'upper' ? '' : '<g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="3.5" width="21" height="14" rx="1.5"/><path d="M12 18v3m-4 0h8"/></g>';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none">${content}${monitor}</svg>`;
  fs.writeFileSync(path.join(family, 'icons', name + '.svg'), svg);
  manifest.icons.push({ status: 'draft', ...previousIcons.get(name), name, file: 'icons/' + name + '.svg', description: intents[name][0], category: 'Window layouts', mustShow: [intents[name][1]], mustNotShow: ['App launcher grid'], confusableWith: Object.keys(glyphs).filter(other => other !== name) });
}
fs.writeFileSync(path.join(family, 'iconset.json'), JSON.stringify(manifest, null, 2));
const font = { fontFiles: ['C:/Windows/Fonts/arial.ttf', 'C:/Windows/Fonts/arialbd.ttf'], loadSystemFonts: false, defaultFontFamily: 'Arial' };
function raster(file, body) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144"><rect width="144" height="144" rx="15" fill="#141820"/><rect x="5" y="5" width="134" height="134" rx="11" fill="none" stroke="#46515f" stroke-width="2"/>${body}</svg>`;
  fs.writeFileSync(path.join(out, file + '.svg'), svg);
  fs.writeFileSync(path.join(out, file + '.png'), new Resvg(svg, { font }).render().asPng());
}
const labels = { 'Stream Deck': ['Stream Deck'], 'Streamer.bot': ['Streamer.bot'], 'Trading Paints': ['Trading Paints'], 'Elgato Wave Link': ['Wave Link'], Firefox: ['Firefox'], 'OBS Studio (64bit)': ['OBS Studio'], SimHub: ['SimHub'], 'SimPro Manager 3': ['SimPro'], Steam: ['Steam'], Plexamp: ['Plexamp'], 'iRacing Screenshot Tool': ['iRacing', 'Screenshot'], 'Garage 61 Telemetry Agent': ['Garage 61'], 'iRacing UI': ['iRacing'] };
for (const app of JSON.parse(fs.readFileSync(path.join(root, 'app-icons/sources.json'), 'utf8').replace(/^\uFEFF/, ''))) {
  const image = fs.readFileSync(app.File).toString('base64'), lines = labels[app.Name];
  const mark = app.Name === 'iRacing Screenshot Tool'
    ? '<g stroke="#63b3ff" stroke-width="5" fill="none" stroke-linejoin="round"><path d="M35 32h17l6-10h28l6 10h17v49H35Z"/><circle cx="72" cy="57" r="17"/></g>'
    : `<image x="34" y="13" width="76" height="76" href="data:image/png;base64,${image}"/>`;
  raster('app-' + slug(app.Name), `${mark}<g fill="white" text-anchor="middle" font-family="Arial" font-weight="bold" font-size="${lines.length > 1 ? 19 : 20}">${lines.map((line, i) => `<text x="72" y="${lines.length > 1 ? 112 + i * 21 : 122}">${escape(line)}</text>`).join('')}</g>`);
}
for (const [name, title, footer] of [['left','ACTIVE','LEFT 25%'],['center','ACTIVE','CENTER 50%'],['right','ACTIVE','RIGHT 25%'],['desk','ARRANGE','DESK LAYOUT'],['upper','CHATGPT','TOP MAX'],['iracing','iRACING','CENTER 50%'],['obs','OBS','RIGHT 25%'],['plexamp','PLEXAMP','LEFT 25%']]) {
  const glyph = name === 'iracing' ? 'center' : name === 'obs' ? 'right' : name === 'plexamp' ? 'left' : name;
  const content = fs.readFileSync(path.join(family, 'icons', glyph + '.svg'), 'utf8').replace(/<svg[^>]*>/, '').replace('</svg>', '').replaceAll('var(--icon-accent)', '#63b3ff').replaceAll('currentColor', '#e6eaf0');
  raster('window-' + name, `<g fill="white" text-anchor="middle" font-family="Arial" font-weight="bold"><text x="72" y="28" font-size="21">${title}</text><text x="72" y="128" font-size="18">${footer}</text></g><g transform="translate(33.6 33) scale(3.2)">${content}</g>`);
}
console.log('Rendered 13 installed app icons and 8 labeled window-layout buttons.');
const files = fs.readdirSync(out).filter(file => file.endsWith('.png'));
const sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="${Math.ceil(files.length / 6) * 148}"><rect width="100%" height="100%" fill="#252b35"/>${files.map((file, index) => `<g transform="translate(${12 + index % 6 * 132} ${12 + Math.floor(index / 6) * 148})"><image width="112" height="112" href="data:image/png;base64,${fs.readFileSync(path.join(out, file)).toString('base64')}"/><text x="56" y="130" font-family="Arial" fill="white" text-anchor="middle" font-size="11">${escape(file.replace('.png', '').replace('app-', ''))}</text></g>`).join('')}</svg>`;
fs.writeFileSync(path.join(root, 'button-proof.png'), new Resvg(sheet, { font }).render().asPng());
const nativeSheet = `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="${Math.ceil(files.length / 6) * 90}"><rect width="100%" height="100%" fill="#252b35"/>${files.map((file, index) => `<image x="${9 + index % 6 * 90}" y="${9 + Math.floor(index / 6) * 90}" width="72" height="72" href="data:image/png;base64,${fs.readFileSync(path.join(out, file)).toString('base64')}"/>`).join('')}</svg>`;
fs.writeFileSync(path.join(root, 'button-proof-72.png'), new Resvg(nativeSheet, { font }).render().asPng());
