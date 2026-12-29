'use strict';
// Only the staged Wave Link copy changes. The host owns the LEDs and hardware.
const fs = require('node:fs'),
  path = require('node:path');
module.exports = function adapt(dir) {
  function edit(name, changes) {
    const file = path.join(dir, name);
    let s = fs.readFileSync(file, 'utf8');
    for (const [before, after] of changes) {
      const next = s.replace(before, after);
      if (s === next) throw Error('Unexpected Wave Link source: ' + name);
      s = next;
    }
    fs.writeFileSync(file, s);
  }
  edit('plugin.cjs', [
    [
      'function renderControl(instance) {',
      `function renderControl(instance) {
  // The hardware belongs to HubDeck. Send only changes in peak brightness.
  if (instance.context.startsWith('faders.')) {
    let color=null;
    if(waveState) {
      try {
        const type=actionType(instance.action);
        const target=resolveWaveLinkTarget(waveState,type,instance.settings);
        const peak=target.isMuted?0:Math.max(0,Math.min(1,readMeter(type,target)||0));
        const level=(26+229*Math.sqrt(peak))/255;
        color='#'+getMasterhubReadoutColor(target).map(v=>Math.round(v*level).toString(16).padStart(2,'0')).join('');
      } catch { /* disconnected targets revert to the configured color */ }
    }
    if(lastDisplays.get(instance.context)!==color){
      lastDisplays.set(instance.context,color);
      sendHostEvent('setFeedback',instance.context,{hubdeckLed:color});
    }
    return;
  }
  if(instance.context.startsWith('rollers.'))return;`,
    ],
    [/^const lighting=!process.*$/m, 'const lighting=null;'],
    [
      'if(lighting?.config.absoluteFaders)absoluteFaders.register(instance)',
      'absoluteFaders.register(instance)',
    ],
    [
      "  if (event.event === 'dialRotate')",
      `  if (event.event === 'slide' && /^faders\\.[0-4]$/.test(context)) {
    absoluteFaders.position('mh-0200-hubdeck',Number(context.split('.')[1]),payload.value);
    return;
  }
  if (event.event === 'dialRotate')`,
    ],
    ['lighting?.config.channelColors?.[target.channelId]', 'channelColors[target.channelId]'],
    [
      'const lighting=null;',
      "const lighting=null; const channelColors=JSON.parse(fs.readFileSync(lightingConfig,'utf8')).channelColors||{};",
    ],
  ]);
  edit('masterhub-absolute-faders.cjs', [
    [
      'static key(context){',
      "static key(context){if(/^faders\\.[0-4]$/.test(context))return 'mh-0200-hubdeck/'+context.split('.')[1];",
    ],
  ]);
  for (const name of ['masterhub-now-playing.cjs', 'masterhub-dial-osd.cjs'])
    edit(name, [["process.env.LOCALAPPDATA, 'opendeck", "process.env.APPDATA, 'dev.hubdeck.app"]]);
};
