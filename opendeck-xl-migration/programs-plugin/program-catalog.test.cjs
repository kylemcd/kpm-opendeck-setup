const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {ProgramCatalog}=require('./program-catalog.cjs');
test('existing buttons retain exact launch targets and acquire a selected program',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'program-catalog-'));fs.mkdirSync(path.join(dir,'profiles'),{recursive:true});const settings={name:'Race app',executable:'example.exe',arguments:'--race',processPaths:['example.exe'],holdMs:1400,longPress:'quit'};
 fs.writeFileSync(path.join(dir,'profiles','page.json'),JSON.stringify({keys:[{action:{uuid:'com.kylemcd.programs.application'},settings,states:[]}]}));const catalog=new ProgramCatalog({root:dir,directory:dir}),resolved=catalog.resolve(settings);
 assert.equal(resolved.programId,'program:race-app');const {programId,...target}=resolved;assert.deepEqual(target,settings);assert.deepEqual(catalog.list(),[{id:'program:race-app',name:'Race app'}]);
});
test('dropdown selection replaces the previous application rather than mixing process targets',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'program-selection-')),catalog=new ProgramCatalog({root:dir,directory:dir});catalog.entries.set('chat',{id:'chat',name:'ChatGPT',settings:{name:'ChatGPT',appId:'example!App',processPaths:['chat.exe']}});
 const next=catalog.resolve({programId:'chat',name:'Other',executable:'other.exe',processPaths:['other.exe'],holdMs:1100});assert.equal(next.appId,'example!App');assert.equal(next.executable,undefined);assert.deepEqual(next.processPaths,['chat.exe']);assert.equal(next.holdMs,1100);
});
