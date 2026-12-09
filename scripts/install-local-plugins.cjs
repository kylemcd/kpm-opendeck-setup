const {loadMachineEnvironment,expandMachineString}=require('../lib/machine-config.cjs');
const machineEnv=loadMachineEnvironment(),machinePath=key=>expandMachineString('${'+key+'}',machineEnv);
const fs=require('node:fs'),path=require('node:path');
const repo=path.resolve(__dirname,'..'),config=machinePath('KPM_OPENDECK_DIR'),backup=path.join(machinePath('KPM_BACKUP_DIR'),'plugins-'+new Date().toISOString().replace(/[:.]/g,'-'));
const sources=[['opendeck-wave-link','com.kylemcd.wavelink.sdPlugin',['manifest.json','plugin.cjs','inspector.html','wave-link-inspector.js','package.json','package-lock.json','node_modules','images','layouts','elgato-assets','masterhub-lighting.json']],['opendeck-masterhub-controls','com.kylemcd.masterhubknobs.sdPlugin',['manifest.json','plugin.cjs','simkit-knob-client.cjs','simkit-knob-controls.cjs','shared','images','inspector.html','inspector.js','package.json','package-lock.json','node_modules']],['opendeck-xl-migration/programs-plugin','com.kylemcd.programs.sdPlugin',['manifest.json','plugin.cjs','program-gestures.cjs','ProgramControl.exe','application.svg']]];
sources.find(([,id])=>id==='com.kylemcd.programs.sdPlugin')[2].push('program-catalog.cjs','discover-programs.ps1','inspector.html','inspector.js');
for(const [folder,,files]of sources)for(const file of files)if(!fs.existsSync(path.join(repo,folder,file)))throw Error('Build/setup prerequisite missing: '+folder+'/'+file);
const nativeDriver=path.join(repo,'patches/masterhub-absolute-faders/build/opendeck-masterhub.exe');
const absolute=JSON.parse(fs.readFileSync(path.join(repo,'opendeck-wave-link/masterhub-lighting.json'),'utf8')).absoluteFaders;
if(absolute){
  if(!fs.existsSync(nativeDriver))throw Error('Run scripts/build-masterhub-driver.ps1 before installing absolute faders.');
  const target=path.join(config,'plugins/pl.kobylarek.masterhub.sdPlugin/bin/x86_64-pc-windows-msvc/opendeck-masterhub.exe');
  if(!fs.existsSync(target))throw Error('Install the MasterHUB hardware plugin before the Wave Link bridge.');
  fs.mkdirSync(backup,{recursive:true});fs.copyFileSync(target,path.join(backup,'opendeck-masterhub.exe'));fs.copyFileSync(nativeDriver,target);
}
for(const [folder,id,files]of sources){const source=path.join(repo,folder),destination=path.join(config,'plugins',id);if(fs.existsSync(destination))fs.cpSync(destination,path.join(backup,id),{recursive:true});fs.mkdirSync(destination,{recursive:true});
  const list=folder==='opendeck-wave-link'?[...new Set([...files,...fs.readdirSync(source).filter(file=>file.endsWith('.cjs')&&!file.endsWith('.test.cjs')&&!/^(build-|install-|setup-|update-|verify-|replace-|create-)/.test(file)),'masterhub-music-feedback.js'])]:files;
  for(const file of list)fs.cpSync(path.join(source,file),path.join(destination,file),{recursive:true});
  if(id==='com.kylemcd.programs.sdPlugin'){fs.mkdirSync(path.join(destination,'node_modules'),{recursive:true});fs.cpSync(path.join(repo,'opendeck-wave-link/node_modules/ws'),path.join(destination,'node_modules/ws'),{recursive:true});}
}
console.log(JSON.stringify({installed:sources.map(([,id])=>id),backup,profilesChanged:false},null,2));
