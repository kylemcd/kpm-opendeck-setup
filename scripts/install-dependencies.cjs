const {spawnSync}=require('node:child_process'),path=require('node:path');
const repo=path.resolve(__dirname,'..');
for(const folder of ['opendeck-wave-link','opendeck-masterhub-controls']){
  const result=spawnSync(process.platform==='win32'?'npm.cmd':'npm',['ci','--ignore-scripts'],{cwd:path.join(repo,folder),stdio:'inherit',shell:process.platform==='win32'});if(result.status!==0)process.exit(result.status||1);
}
const built=spawnSync(process.execPath,['build-plugin.cjs'],{cwd:path.join(repo,'opendeck-masterhub-controls'),stdio:'inherit'});if(built.status!==0)process.exit(built.status||1);
