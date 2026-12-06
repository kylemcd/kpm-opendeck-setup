const {loadMachineEnvironment,expandMachineString}=require('../lib/machine-config.cjs');
const machineEnv=loadMachineEnvironment(),machinePath=key=>expandMachineString('${'+key+'}',machineEnv);
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const repo=path.resolve(__dirname,'..'),config=machinePath('KPM_OPENDECK_DIR'),plugin=path.join(config,'plugins/com.dreadheadhippy.ampdeckplus.sdPlugin'),patchRoot=path.join(repo,'patches/ampdeck'),metadata=JSON.parse(fs.readFileSync(path.join(patchRoot,'manifest.json')));
const sha=text=>crypto.createHash('sha256').update(text).digest('hex'),normalized=file=>fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n');
const actual=JSON.parse(fs.readFileSync(path.join(plugin,'manifest.json')));if(actual.Version!==metadata.version)throw Error('Patch baseline is Ampdeck '+metadata.version+'. Review the diff before using another version.');
const bridgePath=path.join(config,'plugins/com.kylemcd.wavelink.sdPlugin/masterhub-readout-bridge.json');let bridge;
if(fs.existsSync(bridgePath))bridge=JSON.parse(fs.readFileSync(bridgePath));else{bridge={port:18884,key:crypto.randomBytes(32).toString('hex')};fs.writeFileSync(bridgePath,JSON.stringify(bridge,null,2));}
if(!/^[a-f0-9]{64}$/.test(bridge.key))throw Error('Invalid local readout bridge key');
const files=metadata.files.map(item=>({...item,current:normalized(path.join(plugin,item.file))}));
const pending=files.filter(item=>sha(item.current.split(bridge.key).join(metadata.bridgeKeyMarker))!==item.patchedTemplateSha256);
for(const item of pending)if(sha(item.current)!==item.baselineSha256)throw Error('Ampdeck '+item.file+' differs from the verified baseline. No files were patched.');
const backup=path.join(machinePath('KPM_BACKUP_DIR'),'ampdeck-'+new Date().toISOString().replace(/[:.]/g,'-'));fs.mkdirSync(backup,{recursive:true});
for(const item of pending){fs.writeFileSync(path.join(backup,item.file),item.current);fs.writeFileSync(path.join(plugin,item.file),item.current);const result=cp.spawnSync('git',['apply','--',path.join(patchRoot,item.file+'.patch')],{cwd:plugin,encoding:'utf8'});if(result.status!==0)throw Error('Ampdeck patch failed; original files are in '+backup);let text=normalized(path.join(plugin,item.file));if(sha(text)!==item.patchedTemplateSha256)throw Error('Ampdeck patched file hash differs');text=text.split(metadata.bridgeKeyMarker).join(bridge.key);fs.writeFileSync(path.join(plugin,item.file),text);}
console.log(JSON.stringify({patched:pending.length,localBridgeKeyStored:true,backup},null,2));
