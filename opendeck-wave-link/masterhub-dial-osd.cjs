'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { Resvg } = require('@resvg/resvg-js');
const { renderMasterhubMusicReadout } = require('./masterhub-music-renderer.cjs');
const cache = new Map();
let sequence = 0;
const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

/** Render a temporary 240-pixel dial readout; values come from the application after its update. */
function renderDialReadout({ label, value, unit = '', detail = '', color = [66, 148, 225], music }) {
  if (music) return renderMasterhubMusicReadout(music);
  const key = JSON.stringify([label, value, unit, detail, color]);
  if (cache.has(key)) return cache.get(key);
  const rgb = color.map(v => Math.max(0, Math.min(255, Math.round(Number(v) || 0))));
  const background = rgb.map(v => Math.round(v * 0.42));
  const text = escape(value);
  const fontSize = String(value).length > 7 ? 28 : String(value).length > 4 ? 52 : 76;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><circle cx="120" cy="120" r="120" fill="rgb(${background})"/><circle cx="120" cy="120" r="113" fill="none" stroke="rgb(${rgb})" stroke-width="4.5"/><g fill="white" font-family="Arial" text-anchor="middle"><text x="120" y="62" font-size="20">${escape(String(label).slice(0, 20))}</text><text x="120" y="140" font-size="${fontSize}" font-weight="bold">${text}</text><text x="120" y="168" font-size="23">${escape(unit)}</text><text x="120" y="194" font-size="13" fill="#d2d9e5">${escape(String(detail).slice(0, 25))}</text></g></svg>`;
  const png = new Resvg(svg, { font: { fontFiles: [path.join(process.env.WINDIR || 'C:/Windows', 'Fonts/arial.ttf')], loadSystemFonts: false, defaultFontFamily: 'Arial' } }).render().asPng();
  const image = 'data:image/png;base64,' + png.toString('base64');
  if (cache.size >= 64) cache.delete(cache.keys().next().value);
  cache.set(key, image);
  return image;
}

/** Publish one short-lived display packet atomically; no continuous telemetry or meter updates trigger it. */
function publishDialReadout(readout, { file = path.join(process.env.LOCALAPPDATA, 'opendeck/masterhub-dial-osd.json'), now = Date.now, durationMs = 3000 } = {}) {
  const createdAt = now();
  const temporary = file + '.' + process.pid + '.tmp';
  try {
    const packet = { id: `${process.pid}-${createdAt}-${++sequence}`, createdAt, expiresAt: createdAt + Math.max(1, Math.min(3000, Math.round(durationMs) || 3000)),
      label: String(readout.label), value: readout.value, unit: readout.unit || '', image: renderDialReadout(readout) };
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(temporary, JSON.stringify(packet));
    fs.renameSync(temporary, file);
    return packet;
  } catch (error) {
    console.error('MasterHUB dial readout: ' + error.message);
    return null;
  }
}
module.exports = { renderDialReadout, publishDialReadout };
