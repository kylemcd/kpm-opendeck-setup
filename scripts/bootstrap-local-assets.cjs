const {loadMachineEnvironment,expandMachineString}=require('../lib/machine-config.cjs');
const machineEnv=loadMachineEnvironment(),machinePath=key=>expandMachineString('${'+key+'}',machineEnv);
const fs=require('node:fs'),path=require('node:path');
const repo=path.resolve(__dirname,'..'),plugins=path.join(machinePath('KPM_OPENDECK_DIR'),'plugins'),destination=path.join(repo,'opendeck-wave-link/elgato-assets');
const own=path.join(plugins,'com.kylemcd.wavelink.sdPlugin/elgato-assets');
const official=process.argv[2]||path.join(plugins,'com.elgato.wave-link.sdPlugin');
if(fs.existsSync(own))fs.cpSync(own,destination,{recursive:true});
else if(fs.existsSync(path.join(official,'imgs'))&&fs.existsSync(path.join(official,'layouts'))){fs.mkdirSync(destination,{recursive:true});for(const folder of ['imgs','layouts'])fs.cpSync(path.join(official,folder),path.join(destination,folder),{recursive:true});}
else throw Error('Wave Link artwork is required. Supply an installed/extracted official Wave Link plugin directory, or run this on a PC with the custom Wave Link plugin installed.');
console.log('Imported local Wave Link artwork into the Git-ignored asset cache.');
