'use strict';
const fs = require('node:fs');
const path = require('node:path');
const prefix = 'com.kylemcd.wavelink';
const descriptions = [
  ['channel', 'Channel Volume & Mute', 'Control a channel in a selected mix.'],
  ['mix', 'Mix Volume & Mute', 'Control Personal, Stream, Mic, or Music Mix volume.'],
  ['output', 'Output Volume & Mute', 'Control a physical output device.'],
  ['switchoutput', 'Switch Output', 'Cycle selected output devices for a mix.'],
  ['input', 'Microphone Gain & Mute', 'Control an input device gain or mute.'],
];
const actions = descriptions.map(([id, name, tooltip]) => ({ UUID: `${prefix}.${id}`, Name: name, Tooltip: tooltip,
  Icon: `elgato-assets/imgs/actions/${{channel:'channelLevel/channelLevelCategory',mix:'mixLevel/mixLevelCategory',output:'outputControl/outputControlCategory',switchoutput:'mainOutputDevice/mainOutputDeviceCategory',input:'waveControl/waveControlCategory'}[id]}`,
  Controllers: id === 'switchoutput' ? ['Keypad'] : ['Keypad', 'Encoder'],
  States: [{ Image: `elgato-assets/imgs/actions/${{channel:'channelLevel/channelLevel',mix:'mixLevel/mixLevel',output:'outputControl/outputControl',switchoutput:'mainOutputDevice/mainOutputDevice',input:'waveControl/waveControl'}[id]}`, ShowTitle: false }], SupportedInMultiActions: false,
  PropertyInspectorPath: 'inspector.html', ...(id !== 'switchoutput' ? { Encoder: { layout: 'layouts/volume.json' } } : {}),
}));
const manifest = { Name: 'Wave Link 3 for OpenDeck', Description: 'Direct local Wave Link 3 volume, mute, and output controls.',
  Author: 'Kyle', Version: '1.0.0', UUID: prefix, SDKVersion: 2, Software: { MinimumVersion: '6.5' },
  Nodejs: { Version: '20' }, CodePath: 'plugin.cjs', CodePathWin: 'plugin.cjs',
  Icon: 'elgato-assets/imgs/plugin/category-icon', Category: 'Wave Link 3', CategoryIcon: 'elgato-assets/imgs/plugin/category-icon',
  OS: [{ Platform: 'windows', MinimumVersion: '10' }], Actions: actions };
fs.mkdirSync(path.join(__dirname, 'images'), { recursive: true });
fs.mkdirSync(path.join(__dirname, 'layouts'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'manifest.json'), JSON.stringify(manifest, null, 2));
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144"><rect width="144" height="144" rx="16" fill="#111827"/><g fill="none" stroke="#60a5fa" stroke-width="8" stroke-linecap="round"><path d="M28 62v20M50 40v64M72 26v92M94 45v54M116 60v24"/></g></svg>';
fs.writeFileSync(path.join(__dirname, 'images/wave.svg'), svg);
// A single SVG preserves Elgato's gradients and placement in OpenDeck's encoder renderer.
const dialLayout={id:`${prefix}.volume`,items:[{key:'canvas',type:'pixmap',rect:[0,0,200,100],zOrder:0}]};
fs.writeFileSync(path.join(__dirname,'layouts/volume.json'),JSON.stringify(dialLayout,null,2));
console.log('Built Wave Link 3 OpenDeck manifest, icons, and dial layout');
