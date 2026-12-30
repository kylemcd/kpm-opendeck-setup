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
  // Keep the fader colors visible at full brightness, even on silent channels.
  if (instance.context.startsWith('faders.')) {
    let color=null;
    if(waveState) {
      try {
        const type=actionType(instance.action);
        const target=resolveWaveLinkTarget(waveState,type,instance.settings);
        const rgb=getMasterhubReadoutColor(target);
        const max=Math.max(1,...rgb);
        // Only the microphone follows speech. Hold across short pauses between words.
        const mic=type==='channel' && (target.channelId?.startsWith('{0.0.1.') || /^microphone$/i.test(target.name));
        const now=Date.now();
        if(mic && !target.isMuted && readMeter(type,target)>=0.02) instance.micLitUntil=now+400;
        const gain=mic && (target.isMuted || !(instance.micLitUntil>now)) ? 0.4 : 1;
        color='#'+rgb.map(v=>Math.round(v*255*gain/max).toString(16).padStart(2,'0')).join('');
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
