const {spawnSync}=require('node:child_process'),path=require('node:path');
const repo=path.resolve(__dirname,'..');
for(const folder of ['opendeck-wave-link']){
  const result=spawnSync(process.platform==='win32'?'npm.cmd':'npm',['ci','--ignore-scripts'],{cwd:path.join(repo,folder),stdio:'inherit',shell:process.platform==='win32'});if(result.status!==0)process.exit(result.status||1);
}
