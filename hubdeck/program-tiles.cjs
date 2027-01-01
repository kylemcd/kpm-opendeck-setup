'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { Resvg } = require('../opendeck-wave-link/node_modules/@resvg/resvg-js');

function tile(out, file, lines) {
  const logo = fs.readFileSync(file).toString('base64');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144">
    <rect x="5" y="5" width="134" height="134" rx="12" fill="#141a22" stroke="#404b5b" stroke-width="2"/>
    <image href="data:image/png;base64,${logo}" x="40" y="${lines.length === 1 ? 15 : 12}" width="64" height="64"/>
    <g text-anchor="middle" fill="white" font-family="Arial" font-size="19" font-weight="bold">
    ${lines.map((line,i) => `<text x="72" y="${lines.length === 1 ? 121 : 106 + i*22}">${line}</text>`).join('')}
    </g></svg>`;
  const png = new Resvg(svg).render().asPng();
  const image = createHash('sha256').update(png).digest('hex').slice(0,16) + '.png';
  fs.mkdirSync(path.join(out,'images'), {recursive:true});
  fs.writeFileSync(path.join(out,'images',image), png);
  return {image, fit:'fill'};
}

// Update the two artwork overrides before generating the shared double-press bindings.
module.exports = function programTiles(controls, indicators, out, hubIcon, local = process.env.LOCALAPPDATA) {
  const target = path.join(local,'HubDeck','hubdeck.exe');
  const key = controls['rd05/keys.14'];
  if (hubIcon && fs.existsSync(target) && key?.action === 'core.launch' &&
      /^(hubdeck|stream deck|streamdeck)\.(exe|lnk)$/i.test(path.basename(key.params.target))) {
    const previous = key.params.target;
    key.params.target = target;
    if (!Object.values(controls).some(b => b.params?.target === previous)) delete indicators[previous];
    indicators[target] = ['hubdeck.exe'];
    key.look = tile(out,hubIcon,['HubDeck']);
  }
  for (const [id,b] of Object.entries(controls)) {
    if (!id.startsWith('rd05/keys.') || b.action !== 'core.launch') continue;
    if (indicators[b.params.target]?.[0]?.toLowerCase() !== 'iracing screenshot tool.exe') continue;
    const icon = path.join(local,'Programs','iracing-screenshot-tool','resources','icon.png');
    if (fs.existsSync(icon)) b.look = tile(out,icon,['iRacing','Screenshot']);
  }
};
