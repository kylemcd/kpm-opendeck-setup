'use strict';
const {Resvg}=require('@resvg/resvg-js');
const colors=new Map();

/** Extracts the channel's actual icon background color, excluding black glyphs and transparent pixels. */
function getWaveLinkColor(target){
  const image=target.image?.imgData;
  if(!image)return [66,148,225];
  if(colors.has(image))return colors.get(image);
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><image width="32" height="32" href="data:image/png;base64,${image}"/></svg>`;
  const pixels=new Resvg(svg,{font:{loadSystemFonts:false}}).render().pixels;
  const bins=new Map();
  for(let i=0;i<pixels.length;i+=4){
    const rgb=[pixels[i],pixels[i+1],pixels[i+2]],high=Math.max(...rgb),low=Math.min(...rgb);
    if(pixels[i+3]<200||high<70||high-low<35)continue;
    const key=rgb.map(value=>value>>4).join(',');
    const bin=bins.get(key)||{count:0,sum:[0,0,0]};bin.count++;rgb.forEach((value,index)=>{bin.sum[index]+=value;});bins.set(key,bin);
  }
  const dominant=[...bins.values()].sort((a,b)=>b.count-a.count)[0];
  const rgb=dominant?dominant.sum.map(value=>Math.round(value/dominant.count)):[66,148,225];
  colors.set(image,rgb);return rgb;
}
module.exports={getWaveLinkColor};
