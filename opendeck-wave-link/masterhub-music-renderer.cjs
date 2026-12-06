'use strict';
const { Resvg } = require('@resvg/resvg-js');
const path = require('node:path');
const font = { fontFiles: ['arial.ttf', 'arialbd.ttf'].map(file => path.join(process.env.WINDIR || 'C:/Windows', 'Fonts', file)), loadSystemFonts: false, defaultFontFamily: 'Arial' };
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const measurements = new Map();
function width(text, size, weight) {
  const key = JSON.stringify([text, size, weight]);
  if (!measurements.has(key)) {
    if (measurements.size > 512) measurements.clear();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="4096" height="100"><text x="0" y="50" font-family="Arial" font-size="${size}" font-weight="${weight}">${escape(text)}</text></svg>`;
    measurements.set(key, new Resvg(svg, { font }).innerBBox()?.width || 0);
  }
  return measurements.get(key);
}
function ellipsize(text, max, size, weight) {
  if (width(text, size, weight) <= max) return text;
  const chars = Array.from(text);
  while (chars.length && width(chars.join('') + '…', size, weight) > max) chars.pop();
  return chars.join('').trimEnd() + '…';
}
function titleLines(title) {
  const words = String(title || 'Plexamp').trim().split(/\s+/);
  let first = words.shift() || 'Plexamp';
  while (words.length && width(first + ' ' + words[0], 20, 700) <= 164) first += ' ' + words.shift();
  return [ellipsize(first, 164, 20, 700), ...(words.length ? [ellipsize(words.join(' '), 164, 20, 700)] : [])];
}

/** Accept only bounded embedded PNG/JPEG album covers, never remote URLs or SVG. */
function isMusicArtwork(value) {
  if (typeof value !== 'string' || value.length > 96000 || !/^data:image\/(png|jpe?g);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
  const bytes = Buffer.from(value.split(',')[1], 'base64');
  const bounded = (w, h) => w > 0 && h > 0 && w <= 512 && h <= 512;
  if (value.startsWith('data:image/png;')) return bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) && bounded(bytes.readUInt32BE(16), bytes.readUInt32BE(20));
  if (bytes[0] !== 255 || bytes[1] !== 216) return false;
  let pos = 2;
  while (pos + 8 < bytes.length) {
    if (bytes[pos++] !== 255) return false;
    while (bytes[pos] === 255) pos++;
    const marker = bytes[pos++];
    if (marker === 217 || marker === 218) break;
    if (marker === 1 || marker >= 208 && marker <= 215) continue;
    const length = bytes.readUInt16BE(pos);
    if (length < 2 || pos + length > bytes.length) return false;
    if ([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)) return bounded(bytes.readUInt16BE(pos + 5), bytes.readUInt16BE(pos + 3));
    pos += length;
  }
  return false;
}

/** Render album cover and measured song text, with vector playback symbols, on the native round screen. */
function renderMasterhubMusicReadout({ operation, title = '', artist = '', artwork = '', playbackState = '' }) {
  const lines = titleLines(title), artistText = ellipsize(String(artist), 124, 14, 400);
  const playback = ['playpause', 'playing', 'paused'].includes(operation);
  const paused = operation === 'paused' || operation === 'playpause' && playbackState === 'playing';
  const mark = paused ? '<rect x="101" y="57" width="13" height="46" rx="3"/><rect x="126" y="57" width="13" height="46" rx="3"/>' : '<path d="M106 54 148 80 106 106Z"/>';
  const cover = isMusicArtwork(artwork) ? `<image href="${artwork}" x="66" y="26" width="108" height="108" preserveAspectRatio="xMidYMid slice" clip-path="url(#cover)"/>`
    : '<rect x="66" y="26" width="108" height="108" rx="12" fill="#1d4030"/><path d="M112 97V53l34-7v43m-34-26 34-7" fill="none" stroke="#b5e4c8" stroke-width="6" stroke-linecap="round"/><ellipse cx="102" cy="98" rx="10" ry="7" fill="#b5e4c8"/><ellipse cx="136" cy="90" rx="10" ry="7" fill="#b5e4c8"/>';
  const badge = operation === 'nowplaying' ? '' : playback ? `<circle cx="120" cy="80" r="39" fill="#000" fill-opacity=".72"/><g fill="white">${mark}</g>`
    : `<circle cx="178" cy="134" r="15" fill="#07994a"/><g transform="translate(170 128) ${operation === 'previous' ? 'translate(16 0) scale(-1 1)' : ''}" stroke="white" stroke-width="2" stroke-linejoin="round" fill="none"><path d="m0 0 6 6-6 6m6-12 6 6-6 6m8-12v12"/></g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><defs><clipPath id="cover"><rect x="66" y="26" width="108" height="108" rx="12"/></clipPath><clipPath id="round"><circle cx="120" cy="120" r="120"/></clipPath></defs><g clip-path="url(#round)"><circle cx="120" cy="120" r="120" fill="#101b16"/><circle cx="120" cy="120" r="113" fill="none" stroke="#00dc5a" stroke-width="3"/>${cover}${badge}<g font-family="Arial" text-anchor="middle" fill="white" font-weight="700" font-size="20">${lines.map((line, i) => `<text x="120" y="${lines.length === 1 ? 173 : 162 + i * 24}">${escape(line)}</text>`).join('')}</g><text x="120" y="${lines.length === 1 ? 202 : 208}" text-anchor="middle" font-family="Arial" font-size="14" fill="#c3d5ca">${escape(artistText)}</text></g></svg>`;
  return 'data:image/png;base64,' + new Resvg(svg, { font }).render().asPng().toString('base64');
}
module.exports = { isMusicArtwork, renderMasterhubMusicReadout };
