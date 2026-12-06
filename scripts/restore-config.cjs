'use strict';
const path=require('node:path');
const {loadMachineEnvironment,expandMachineString}=require('../lib/machine-config.cjs');
const {prepareRestore,applyRestore}=require('../lib/config-restore.cjs');
const repo=path.resolve(__dirname,'..'),env=loadMachineEnvironment(),apply=process.argv.includes('--apply');
const options={repo,env,privateMode:process.argv.includes('--private'),includeLegacy:process.argv.includes('--include-legacy')};
const plan=prepareRestore({...options,artwork:apply});
if(!apply)console.log(JSON.stringify({dryRun:true,configurationFiles:plan.count,missingSettings:plan.missing,privateMode:options.privateMode,instructions:'Configure .env.local. Close OpenDeck and helpers before restoring with --apply.'},null,2));
else{
  if(plan.missing.length)throw Error('Set these values in .env.local: '+plan.missing.join(', '));
  const root=expandMachineString('${KPM_OPENDECK_DIR}',env),backup=path.join(expandMachineString('${KPM_BACKUP_DIR}',env),'restore-'+new Date().toISOString().replace(/[:.]/g,'-'));
  applyRestore(plan,{root,backup});console.log(JSON.stringify({restored:plan.count,backup,credentials:'Existing credentials preserved; new accounts need sign-in.'},null,2));
}
