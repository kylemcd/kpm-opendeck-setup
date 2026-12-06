const { Resvg } = require('../opendeck-wave-link/node_modules/@resvg/resvg-js');
const pages = {
  racing: { colors: ['#3598c5','#047eb6'], meaning: 'Monitor and steering wheel for Racing', body: '<path d="M74 114H60a10 10 0 0 1-10-10V60a10 10 0 0 1 10-10h122a10 10 0 0 1 10 10v44a10 10 0 0 1-10 10h-16"/><circle cx="120" cy="150" r="41"/><circle cx="120" cy="150" r="12"/><path d="M79 150h29m24 0h29m-41 12v29"/>' },
  audio: { colors: ['#8f49d0','#731bc4'], meaning: 'Headphones for Audio', body: '<path d="M62 136v-20a58 63 0 0 1 116 0v20"/><rect x="62" y="120" width="31" height="64" rx="10"/><rect x="147" y="120" width="31" height="64" rx="10"/>' },
  replay: { colors: ['#dcac4f','#d39823'], meaning: 'Video camera for Replay', body: '<rect x="52" y="77" width="94" height="86" rx="8"/><path d="m146 104 45-22v78l-45-22Z"/>' },
  streaming: { colors: ['#ff6e58','#ff4a2d'], meaning: 'Broadcast antenna and radio waves for Streaming', body: '<path d="M66 69c-29 29-29 73 0 102m108-102c29 29 29 73 0 102M91 94c-15 15-15 37 0 52m58-52c15 15 15 37 0 52m-29 8v32"/><circle cx="120" cy="120" r="9"/>' },
  programs: { colors: ['#48af4f','#1a9c23'], meaning: 'Application window with controls for Programs', body: '<rect x="49" y="65" width="142" height="112" rx="10"/><path d="M77 97h59m2 44v10m24-29v29"/><rect x="77" y="124" width="29" height="25"/>' },
  tools: { colors: ['#c134f8','#b103f7'], meaning: 'Open-ended wrench for Tools', body: '<path d="m177 45-33 32 23 23 33-33c6 24-8 49-31 53-9 2-18 0-26-3l-73 73c-6 6-16 6-22 0s-6-16 0-22l73-73c-5-12-4-25 2-35 11-18 32-25 54-15Z"/>' }
};
function pageName(value) {
  const name = String(value).replace(/^\d+\s+/, '').toLowerCase();
  return ({ utilites: 'tools', utilities: 'tools', 'racing extras': 'racing', cameras: 'replay', 'stream levels': 'streaming', lighting: 'tools' })[name] || name;
}
/** Preserve page symbols and colors as editable vectors, rasterized once at native 240-pixel dial resolution. */
function pageDialSvg(value) {
  const page = pages[pageName(value)];
  if (!page) throw Error('Dial page artwork: unknown page ' + value);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><defs><linearGradient id="page" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${page.colors[0]}"/><stop offset="1" stop-color="${page.colors[1]}"/></linearGradient></defs><circle cx="120" cy="120" r="120" fill="url(#page)"/><circle cx="120" cy="120" r="113" fill="none" stroke="#f7f7f7" stroke-width="4.5"/><g fill="none" stroke="#f7f7f7" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">${page.body}</g></svg>`;
}
/** Return a native-size page PNG with no scaled bitmap embedded in its source. */
function renderDialPageArtwork(value) { return new Resvg(pageDialSvg(value)).render().asPng(); }
module.exports = { pageDialSvg, renderDialPageArtwork, pageDialDefinitions: pages };
