const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {prepareRestore,applyRestore,inside}=require('./config-restore.cjs');
function fixture(t){const root=fs.mkdtempSync(path.join(os.tmpdir(),'kpm-restore-test-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));const repo=path.join(root,'repo'),live=path.join(root,'live'),backup=path.join(root,'backup');fs.mkdirSync(path.join(repo,'config/templates'),{recursive:true});return {root,repo,live,backup,env:{KPM_OPENDECK_DIR:live,KPM_DEVICE:'fixture-device'}};}
function json(file,value){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(value));}
test('restore renders device paths and preserves login credentials while backing up prior settings',t=>{
  const f=fixture(t);json(path.join(f.repo,'config/template-manifest.json'),{templates:[{file:'config/templates/settings.json',destination:'settings/${KPM_DEVICE}.json'}]});json(path.join(f.repo,'config/templates/settings.json'),{token:'',volume:25});json(path.join(f.live,'settings/fixture-device.json'),{token:'fixture-login-secret',volume:80});
  const plan=prepareRestore(f);assert.equal(plan.count,1);assert.equal(fs.existsSync(f.backup),false);applyRestore(plan,{root:f.live,backup:f.backup});assert.deepEqual(JSON.parse(fs.readFileSync(path.join(f.live,'settings/fixture-device.json'))),{token:'fixture-login-secret',volume:25});assert.equal(JSON.parse(fs.readFileSync(path.join(f.backup,'settings/fixture-device.json'))).volume,80);
});
test('a missing binding aborts the entire restore before any file is changed',t=>{
  const f=fixture(t);json(path.join(f.repo,'config/template-manifest.json'),{templates:[{file:'config/templates/a.json',destination:'a.json'},{file:'config/templates/b.json',destination:'b.json'}]});json(path.join(f.repo,'config/templates/a.json'),{volume:10});json(path.join(f.repo,'config/templates/b.json'),{device:'${KPM_UNKNOWN}'});const plan=prepareRestore(f);assert.deepEqual(plan.missing,['KPM_UNKNOWN']);assert.throws(()=>applyRestore(plan,{root:f.live,backup:f.backup}),/Missing/);assert.equal(fs.existsSync(f.live),false);
});
test('private snapshots use their own image archive and legacy layouts only when requested',t=>{
  const f=fixture(t),snapshot=path.join(f.root,'snapshot');json(path.join(snapshot,'restore-manifest.json'),{current:[{file:'config/current/a.json',destination:'a.json'}],legacy:[{file:'config/legacy/b.json',destination:'b.json'}],images:'config/images'});json(path.join(snapshot,'current/a.json'),{private:true});json(path.join(snapshot,'legacy/b.json'),{legacy:true});fs.mkdirSync(path.join(snapshot,'images'));fs.writeFileSync(path.join(snapshot,'images/test.png'),'fixture');f.env.KPM_PRIVATE_CONFIG_DIR=snapshot;
  const plan=prepareRestore({...f,privateMode:true});assert.equal(plan.count,1);applyRestore(plan,{root:f.live,backup:f.backup});assert.equal(fs.readFileSync(path.join(f.live,'images/test.png'),'utf8'),'fixture');assert.equal(prepareRestore({...f,privateMode:true,includeLegacy:true}).count,2);assert.throws(()=>prepareRestore({...f,includeLegacy:true}),/requires/);
});
test('configuration paths cannot escape the selected destination',()=>{assert.throws(()=>inside('/fixture/root','../outside'),/escapes/);});

test('private knob restores migrate only the retired actions and preserve targets and steps',t=>{
  const f=fixture(t),dir=path.join(f.root,'snapshot'),file=path.join(dir,'knobs.json');
  f.env.KPM_PRIVATE_CONFIG_DIR=dir;
  json(path.join(dir,'restore-manifest.json'),{current:[{file:'knobs.json',destination:'knobs.json'}],images:'images'});
  const music={action:{uuid:'music'},settings:{mode:'skip'}};
  const old={sliders:[
    {action:{uuid:'com.kylemcd.masterhubknobs.ffb'},settings:{stepNm:2}},music,
    {action:{uuid:'com.kylemcd.masterhubknobs.lighting'},settings:{lightingProfileId:'room',lightingDeviceId:'desk',stepPercent:7}}
  ]};
  json(file,old);
  const [ffb,unchanged,light]=prepareRestore({...f,privateMode:true}).files[0].value.sliders;
  for(const dial of [ffb,light]){
    assert.equal(dial.action.uuid,'net.simkit.streamdeck.control');
    assert.equal(dial.settings.pageDialReadout,true);
  }
  assert.deepEqual([ffb.settings.dialSteps,ffb.settings.dialPress,ffb.settings.ffbReadout,ffb.settings.simhubRole,ffb.settings.simhubReverseRole],[2,'readout','strength','FFB Increase','FFB Decrease']);
  assert.deepEqual([light.settings.lightingProfileId,light.settings.lightingDeviceId,light.settings.value],['room','desk',7]);
  assert.deepEqual(unchanged,music);
  assert.deepEqual(JSON.parse(fs.readFileSync(file)),old);
});
