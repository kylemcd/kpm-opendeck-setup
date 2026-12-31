'use strict';
const { Resvg } = require('../opendeck-wave-link/node_modules/@resvg/resvg-js');
const { pageDialDefinitions } = require('../opendeck-xl-migration/dial-page-artwork.cjs');

// Sim Kit glyph name and the Racing Desk color family for each page.
const pages = {
  '': ['steering-wheel', 'racing'],
  rd04: ['broadcast', 'streaming'],
  rd02: ['headphones', 'audio'],
  rd03: ['video-camera', 'replay'],
  rd05: ['grid-layout', 'programs'],
  rd06: ['settings', 'tools'],
  rd07: ['race-flag', 'racing'],
  rd08: ['camera', 'replay'],
  rd09: ['audio-mixer', 'streaming'],
  rd10: ['bar-chart', 'racing'],
};

function png(svg) {
  return 'data:image/png;base64,' + new Resvg(svg).render().asPng().toString('base64');
}

module.exports = function pageIcons({ glyphs }) {
  const result = { marks: {} };
  for (const [id, [key, family]] of Object.entries(pages)) {
    const svg = glyphs['app:' + key];
    if (!svg) throw new Error('Missing Sim Kit glyph ' + key);
    const [light, dark] = pageDialDefinitions[family].colors;
    const glyph = (color, size) => svg.replaceAll('currentColor', color)
      .replace('width="24"', 'width="' + size + '"').replace('height="24"', 'height="' + size + '"');
    result.marks[id] = png(glyph('#ffffff', 144));
    result[id] = png(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240">
      <defs><linearGradient id="page" x2="1" y2="1">
        <stop stop-color="${light}"/><stop offset="1" stop-color="${dark}"/>
      </linearGradient></defs>
      <circle cx="120" cy="120" r="120" fill="url(#page)"/>
      <circle cx="120" cy="120" r="113" fill="none" stroke="#f7f7f7" stroke-width="4.5"/>
      <g transform="translate(36 36)">${glyph('#f7f7f7', 168)}</g>
    </svg>`);
  }
  return result;
};
