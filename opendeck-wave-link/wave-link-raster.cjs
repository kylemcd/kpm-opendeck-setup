'use strict';
const {Resvg}=require('@resvg/resvg-js');
const path=require('node:path');
const fontFile=path.join(process.env.WINDIR||'C:\\Windows','Fonts','arial.ttf');

/** Renders SVG before sending it to OpenDeck, whose encoder SVG build cannot decode embedded channel PNGs. */
function rasterizeWaveLinkSvg(svg){
  const renderer=new Resvg(svg,{font:{fontFiles:[fontFile],loadSystemFonts:false,defaultFontFamily:'Arial'}});
  return 'data:image/png;base64,'+renderer.render().asPng().toString('base64');
}
module.exports={rasterizeWaveLinkSvg};
