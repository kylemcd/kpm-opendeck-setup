'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { resolveWaveLinkTarget } = require('./wave-link-controls.cjs');
const {getWaveLinkColor}=require('./wave-link-colors.cjs');
const assetRoot = path.join(__dirname, 'elgato-assets');
const svgCache = new Map();
const escapeXml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[char]);

function readDesignAsset(relative) {
  if (!svgCache.has(relative)) svgCache.set(relative, fs.readFileSync(path.join(assetRoot, relative), 'utf8'));
  return svgCache.get(relative);
}
function placeDesignAsset(relative, [x,y,width,height]) {
  const svg = readDesignAsset(relative);
  // Nest the original SVG, preserving its viewBox, gradients, paths and colors.
  return svg.replace(/<svg\b[^>]*>/, root => {
    const viewBox = root.match(/viewBox="([^"]+)"/)?.[1];
    const nativeWidth = root.match(/\bwidth="([\d.]+)"/)?.[1] || width;
    const nativeHeight = root.match(/\bheight="([\d.]+)"/)?.[1] || height;
    return `<svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="${viewBox || `0 0 ${nativeWidth} ${nativeHeight}`}" fill="none">`;
  });
}
function designText(value, [x,y,width,height], size=20, anchor='middle') {
  return `<text x="${anchor === 'start' ? x : x+width/2}" y="${y+height*0.78}" fill="white" font-family="Arial,sans-serif" font-size="${size}" text-anchor="${anchor}" font-weight="400">${escapeXml(value)}</text>`;
}
function mixDesignIcon(image) {
  const names={'face-satisfied':'facesatisfied','logo-obs':'logoobs','logo-twitch':'logotwitch','logo-youtube':'logoyoutube','logo-tiktok':'logotiktok'};
  const name=names[image?.name] || image?.name || 'mixes';
  return fs.existsSync(path.join(assetRoot, `imgs/actions/mixLevel/icons/${name}.svg`))
    ? `imgs/actions/mixLevel/icons/${name}.svg` : 'imgs/actions/mixLevel/icons/mixes.svg';
}
function targetDesignIcon(type, target, rect) {
  if(type==='channel' && /^[A-Za-z0-9+/=]+$/.test(target.image?.imgData || '')) {
    return `<image x="${rect[0]}" y="${rect[1]}" width="${rect[2]}" height="${rect[3]}" href="data:image/png;base64,${target.image.imgData}"/>`;
  }
  return placeDesignAsset(type==='mix' ? mixDesignIcon(target.image)
    : type==='input' ? 'imgs/actions/waveControl/micIcon.svg' : 'imgs/actions/common/speaker.svg', rect);
}

/** Renders Stream Deck keys from the installed Elgato SVG assets and key-layout coordinates. */
function renderWaveLinkKey(instance, state, offlineMessage='Start Wave Link', meterLevel=()=>0) {
  const type=instance.action.split('.').at(-1), settings=instance.settings;
  let content='';
  if(!state) content=placeDesignAsset('imgs/actions/common/keyBackground.svg',[0,0,144,144])
    +placeDesignAsset('imgs/actions/common/modifier/warning.svg',[48,32,48,48])+designText(offlineMessage.slice(0,16),[12,95,120,20],13);
  else if(type==='switchoutput') {
    const selected=state.outputDevices.flatMap(device=>device.outputs).find(output=>output.id===state.mainOutput?.outputId);
    content=placeDesignAsset('imgs/actions/common/keyBackground.svg',[0,0,144,144])
      +placeDesignAsset('imgs/actions/mixOutputDevice/ear.svg',[44,30,56,56])
      +placeDesignAsset('imgs/actions/common/modifier/set.svg',[70,56,30,30])
      +designText(settings.label || selected?.name?.slice(0,15) || 'Select output',[16,95,112,20],14);
  } else {
    try {
      const target=resolveWaveLinkTarget(state,type,settings);
      const operation=settings.buttonOperation || 'toggle';
      if(settings.actionStyle && settings.actionStyle!=='Static' && ['up','down'].includes(operation))
        return renderWaveLinkFader(instance,type,target,meterLevel(type,target));
      const toggle=['toggle','mute','unmute'].includes(operation);
      const background=toggle ? target.isMuted?'keyBackgroundMuted.svg':'keyBackgroundUnmuted.svg' : 'keyBackground.svg';
      content=placeDesignAsset('imgs/actions/common/'+background,[0,0,144,144]);
      const iconRect=type==='channel'?[47,30,50,50]:[44,30,56,56];
      const modifier=operation==='up'?'increase':operation==='down'?'decrease':operation==='set'?'set':null;
      const icon=targetDesignIcon(type,target,iconRect);
      // Elgato's layout cuts a modifier-shaped hole out of the main icon.
      content+=modifier?`<defs><mask id="modifierCutout"><rect width="144" height="144" fill="white"/><rect x="70" y="56" width="30" height="30" rx="15" fill="black"/></mask></defs><g mask="url(#modifierCutout)">${icon}</g>`:icon;
      if(modifier)content+=placeDesignAsset(`imgs/actions/common/modifier/${modifier}.svg`,[70,56,30,30]);
      if(type==='channel')content+=placeDesignAsset(mixDesignIcon(target.mixImage),[26,86,32,32]);
      content+=designText(`${Math.round(target.level*100)}%`,type==='channel'?[66,94,52,20]:[46,94,52,20]);
    } catch { content=placeDesignAsset('imgs/actions/common/keyBackground.svg',[0,0,144,144])
      +placeDesignAsset('imgs/actions/common/modifier/warning.svg',[48,32,48,48])+designText('Select device',[16,95,112,20],16); }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">${content}</svg>`;
}

function renderWaveLinkFader(instance,type,target,meter) {
  const style=instance.settings.actionStyle,vertical=style.endsWith('Vertical');
  const withMeter=style.startsWith('SliderAndLevelmeter');
  const prefix=type==='channel'?'channel':'mix';
  const file=`layouts/key/${prefix}Level/${prefix}${withMeter?'LevelMeter':'Slider'}${vertical?'Vertical':'Horizontal'}.json`;
  const layout=JSON.parse(readDesignAsset(file));
  const level=Math.max(0,Math.min(1,target.level));
  let content='';
  for(const item of [...layout.items].sort((a,b)=>a.zOrder-b.zOrder)){
    const rect=[...item.rect];
    if(item.key==='icon'){content+=targetDesignIcon(type,target,rect);continue;}
    if(item.key==='iconMix'){content+=placeDesignAsset(mixDesignIcon(target.mixImage||target.image),rect);continue;}
    if(item.key==='title'){content+=designText(instance.settings.label||target.name,rect,20,'start');continue;}
    if(item.key==='number'||item.type==='svg')continue;
    if(item.key==='handle'){
      if(vertical)rect[1]+=(1-level)*200;
      else rect[0]+=level*240;
    }
    if(!item.value?.startsWith('./imgs/'))continue;
    const svg=placeDesignAsset(item.value.slice(2),rect);
    if(item.key==='slider'||item.key==='levelMeter'){
      const fraction=item.key==='slider'?level:target.isMuted?0:Math.max(0,Math.min(1,meter));
      const [x,y,width,height]=rect;
      const clip=vertical?[x,y+height*(1-fraction),width,height*fraction]:[x,y,width*fraction,height];
      content+=`<defs><clipPath id="${item.key}Clip"><rect x="${clip[0]}" y="${clip[1]}" width="${clip[2]}" height="${clip[3]}"/></clipPath></defs><g clip-path="url(#${item.key}Clip)">${svg}</g>`;
    }else content+=svg;
  }
  const second=instance.settings.faderPart==='second';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="${vertical?'0 '+(second?144:0):(second?144:0)+' 0'} 144 144">${content}</svg>`;
}

/** Uses the original encoder background and icon positions without inventing live audio meters. */
function renderWaveLinkDial(instance, state, meterLevel=()=>0) {
  try {
    const type=instance.action.split('.').at(-1);
    const target=resolveWaveLinkTarget(state,type,instance.settings);
    const style=instance.settings.actionStyle||'SliderAndLevelmeterHorizontal';
    const masterhub=instance.context?.startsWith('mh-');
    const color=getWaveLinkColor(target),accent=`rgb(${color.join(',')})`;
    const background=masterhub?`<rect width="200" height="100" rx="8" fill="rgb(${color.map(value=>Math.round(value*.25)).join(',')})"/><rect x="1" y="1" width="198" height="98" rx="7" fill="none" stroke="${accent}" stroke-opacity="0.75" stroke-width="2"/>`
      :placeDesignAsset('imgs/actions/common/dialBackground.svg',[4,4,192,92]);
    let content=background
      +targetDesignIcon(type,target,[16,12,24,24])
      +designText((instance.settings.label||target.name).slice(0,15),[48,12,104,24],17,'start')
      +placeDesignAsset(mixDesignIcon(type==='channel'?target.mixImage:target.image),[160,12,24,24]);
    if(style!=='LevelmeterHorizontal'){
      content+=placeDesignAsset('imgs/actions/common/dial.svg',[16,44,130,52]);
      const angle=(-60+Math.max(0,Math.min(1,target.level))*120)*Math.PI/180;
      const endX=81+Math.sin(angle)*35,endY=105-Math.cos(angle)*35;
      content+=`<path d="M81 105L${endX} ${endY}" stroke="white" stroke-width="3"/>`;
    }
    if(style!=='SliderHorizontal'&&style!=='Static'){
      content+=placeDesignAsset('imgs/actions/common/levelMeterBackground.svg',[16,44,130,52]);
      const fraction=target.isMuted?0:Math.max(0,Math.min(1,meterLevel(type,target)));
      const endAngle=(-62+fraction*124)*Math.PI/180;
      const start=[81+Math.sin(-62*Math.PI/180)*47,105-Math.cos(-62*Math.PI/180)*47];
      const end=[81+Math.sin(endAngle)*47,105-Math.cos(endAngle)*47];
      if(fraction>0)content+=`<path d="M${start[0]} ${start[1]}A47 47 0 0 1 ${end[0]} ${end[1]}" fill="none" stroke="${masterhub?accent:fraction>.95?'#FF3C4E':fraction>.75?'#FFFF56':'#81EC67'}" stroke-width="4"/>`;
      if(masterhub)content+=`<rect x="16" y="40" width="168" height="4" rx="2" fill="black" fill-opacity="0.35"/><rect x="16" y="40" width="${Math.round(168*fraction)}" height="4" rx="2" fill="${accent}"/>`;
    }
    content+=designText(String(Math.round(target.level*100)),[140,48,44,24],24)+designText('%',[148,72,36,14],14);
    if(target.isMuted)content+=placeDesignAsset('imgs/actions/common/dialMuted.svg',[4,4,192,92])
      +placeDesignAsset('imgs/actions/waveControl/speakerIconMuted.svg',[152,44,32,32]);
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100">${content}</svg>`;
    return {canvas:`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`};
  } catch {const svg='<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><text x="20" y="55" fill="white" font-size="18">Start Wave Link</text></svg>';return {canvas:`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`};}
}
module.exports={renderWaveLinkKey,renderWaveLinkDial};
