const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {loadMachineEnvironment,expandMachineString,renderMachineTemplate}=require('./machine-config.cjs');
test('local variables expand paths as data and process overrides win',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'opendeck-machine-')),file=path.join(dir,'.env.local');t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));fs.writeFileSync(file,'KPM_OPENDECK_DIR=${USERPROFILE}/custom\nKPM_TEST="$(not-a-command)"\nKPM_STREAMERBOT_PORT=9000\n');
  const env=loadMachineEnvironment({file,base:{USERPROFILE:'C:/Fixture/home',KPM_STREAMERBOT_PORT:'8059'}});assert.equal(expandMachineString('${KPM_OPENDECK_DIR}',env),'C:/Fixture/home/custom');assert.equal(env.KPM_TEST,'$(not-a-command)');assert.equal(env.KPM_STREAMERBOT_PORT,'8059');
});
test('missing bindings fail instead of selecting a different device or writing unresolved IDs',()=>{
  assert.throws(()=>renderMachineTemplate({device:'${KPM_KNOBS_DEVICE_ID}'},{}),/KPM_KNOBS_DEVICE_ID/);
  assert.equal(renderMachineTemplate('${KPM_PLEX_SERVER_URL}',{}),'');
});
test('template object keys and port values retain the expected data types',()=>{
  assert.deepEqual(renderMachineTemplate({'${KPM_KNOBS_DEVICE_ID}/0':{port:'${KPM_STREAMERBOT_PORT}',step:5}},{KPM_KNOBS_DEVICE_ID:'mh-0202-example',KPM_STREAMERBOT_PORT:'8059'}),{'mh-0202-example/0':{port:8059,step:5}});
  assert.throws(()=>renderMachineTemplate('${KPM_STREAMERBOT_PORT}',{KPM_STREAMERBOT_PORT:'oops'}),/invalid port/);
});
test('cyclic environment expansion fails predictably',()=>{
  assert.throws(()=>expandMachineString('${FIRST}',{FIRST:'${SECOND}',SECOND:'${FIRST}'}),/cyclic/);
});
