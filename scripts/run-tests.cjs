const {spawnSync}=require('node:child_process'),path=require('node:path');const repo=path.resolve(__dirname,'..');
for(const args of [
  ['--test','lib/machine-config.test.cjs','lib/config-restore.test.cjs'],
  ['--test',...['wave-link-controls','masterhub-absolute-faders','masterhub-wave-lighting','masterhub-dial-osd','simkit-lighting-dial-osd','masterhub-music-feedback','masterhub-readout-bridge','masterhub-music-renderer','masterhub-now-playing'].map(name=>path.join('opendeck-wave-link',name+'.test.cjs'))],
  ['--test','opendeck-masterhub-controls/simkit-knob-controls.test.cjs','opendeck-masterhub-controls/simkit-ffb-native-input.test.cjs','opendeck-masterhub-controls/ffb-strength-display.test.cjs'],
  ['--test','opendeck-xl-migration/programs-plugin/program-gestures.test.cjs','opendeck-xl-migration/programs-plugin/program-catalog.test.cjs'],
]){const result=spawnSync(process.execPath,args,{cwd:repo,stdio:'inherit'});if(result.status!==0)process.exit(result.status||1);}
