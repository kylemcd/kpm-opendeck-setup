const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {once}=require('node:events'),{spawn}=require('node:child_process'),{WebSocketServer}=require('ws');
const {SimkitKnobClient}=require('./simkit-knob-client.cjs'),{SimkitKnobControls}=require('./simkit-knob-controls.cjs');
async function fixture(t){
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'masterhub-knobs-')),file=path.join(directory,'connection.json'),token='ab'.repeat(32),commands=[];
  const state={iracing:{connected:true,maxForceNm:20},lightingProfiles:[{id:'main',name:'Main',brightness:100,devices:[{id:'desk',name:'Desk Area',brightness:20},{id:'lamp',name:'Lamp',brightness:80}]}]};
  let fail=false,lastBrightness=20;
  const server=http.createServer(async(req,res)=>{
    if(req.headers['x-simkit-stream-deck']!==token){res.writeHead(403).end('{}');return;}
    if(req.method==='GET'&&req.url==='/kpm-sim-kit/v1/stream-deck/state'){res.end(JSON.stringify(state));return;}
    assert.equal(req.method,'POST');assert.equal(req.url,'/kpm-sim-kit/v1/actions/execute');
    const chunks=[];for await(const chunk of req)chunks.push(chunk);const command=JSON.parse(Buffer.concat(chunks));commands.push(command);
    if(fail){fail=false;res.writeHead(503).end('{"message":"Rejected"}');return;}
    if(command.action==='simhub.role'){assert.equal(command.port,8888);assert.equal(command.phase,'tap');assert.equal(command.lease,'');assert(['FFB Increase','FFB Decrease'].includes(command.role));state.iracing.maxForceNm+=command.role==='FFB Increase'?-1:1;}
    else {assert.equal(command.profileId,'main');assert.equal(command.deviceId,'desk');const desk=state.lightingProfiles[0].devices[0];if(command.action==='lighting.brightness')desk.brightness=Math.max(0,Math.min(100,desk.brightness+(command.operation==='increase'?command.amount:-command.amount)));else if(command.action==='lighting.power'){if(desk.brightness){lastBrightness=desk.brightness;desk.brightness=0;}else desk.brightness=lastBrightness;}else throw Error('Unexpected action');}
    res.end('{"ok":true}');
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');fs.writeFileSync(file,JSON.stringify({version:1,port:server.address().port,token}));
  t.after(()=>{server.closeAllConnections();server.close();});
  const client=new SimkitKnobClient({connectionFile:file});return {client,state,commands,file,directory,failNext:()=>{fail=true;}};
}
test('FFB rotation uses confirmed max force, reverses strength correctly, and press never changes it',async t=>{
  const f=await fixture(t),packets=[],controls=new SimkitKnobControls(f.client,{publish:p=>packets.push(p)});
  controls.updateState(await f.client.readState());assert.equal(packets.length,0);
  await controls.gesture('ffb',{stepNm:1},{ticks:2});assert.deepEqual(f.commands,[{action:'simhub.role',role:'FFB Increase',port:8888,phase:'tap',lease:''},{action:'simhub.role',role:'FFB Increase',port:8888,phase:'tap',lease:''}]);assert.equal(packets.at(-1).value,'18.9');
  await controls.gesture('ffb',{stepNm:1},{ticks:-1});assert.deepEqual(f.commands.at(-1),{action:'simhub.role',role:'FFB Decrease',port:8888,phase:'tap',lease:''});assert.equal(packets.at(-1).value,'17.9');
  const count=f.commands.length;await controls.gesture('ffb',{stepNm:1},{press:true});assert.equal(f.commands.length,count);assert.equal(packets.at(-1).value,'17.9');
});
test('lighting changes only the selected target and power presses report actual OFF and ON',async t=>{
  const f=await fixture(t),packets=[],controls=new SimkitKnobControls(f.client,{publish:p=>packets.push(p)}),settings={lightingProfileId:'main',lightingDeviceId:'desk',stepPercent:5};
  await controls.gesture('lighting',settings,{ticks:1});assert.deepEqual(f.commands[0],{action:'lighting.brightness',profileId:'main',deviceId:'desk',operation:'increase',amount:5});assert.equal(packets.at(-1).value,25);assert.equal(f.state.lightingProfiles[0].devices[1].brightness,80);
  await controls.gesture('lighting',settings,{ticks:-1});assert.equal(packets.at(-1).value,20);
  await controls.gesture('lighting',settings,{press:true});assert.equal(packets.at(-1).value,'OFF');
  await controls.gesture('lighting',settings,{press:true});assert.equal(packets.at(-1).value,'ON');assert.equal(f.state.lightingProfiles[0].devices[0].brightness,20);
});
test('offline FFB and missing lighting targets show status without sending a command',async t=>{
  const f=await fixture(t),packets=[],controls=new SimkitKnobControls(f.client,{publish:p=>packets.push(p)});f.state.iracing.connected=false;
  await controls.gesture('ffb',{stepNm:1},{ticks:1});assert.equal(packets.at(-1).value,'NO SIM');
  await controls.gesture('lighting',{lightingProfileId:'main',lightingDeviceId:'removed',stepPercent:5},{ticks:1});assert.equal(packets.at(-1).value,'OFFLINE');assert.equal(f.commands.length,0);
});
test('a rejected command is never retried, and idle polling does not publish readouts',async t=>{
  const f=await fixture(t),packets=[];let clock=1000;const controls=new SimkitKnobControls(f.client,{publish:p=>packets.push(p),now:()=>clock});
  controls.updateState(f.state);assert.equal(packets.length,0);f.failNext();await assert.rejects(controls.gesture('ffb',{stepNm:1},{ticks:1}));assert.equal(f.commands.length,1);assert.equal(packets.at(-1).value,'CHECK SETUP');
  const count=packets.length;clock=5000;controls.updateState(f.state);assert.equal(packets.length,count);
});
test('large FFB turns send separate native binding taps',async t=>{
  const f=await fixture(t),controls=new SimkitKnobControls(f.client,{publish:()=>{}});f.state.iracing.maxForceNm=50;
  await controls.gesture('ffb',{stepNm:1},{ticks:12});assert.equal(f.commands.length,12);assert(f.commands.every(c=>c.action==='simhub.role'&&c.role==='FFB Increase'));assert.equal(f.state.iracing.maxForceNm,38);
});
test('connection token changes are reread and invalid connection ports are rejected',async t=>{
  const f=await fixture(t);assert.equal((await f.client.readState()).iracing.maxForceNm,20);const original=JSON.parse(fs.readFileSync(f.file));
  fs.writeFileSync(f.file,JSON.stringify({...original,token:'cd'.repeat(32)}));await assert.rejects(f.client.readState(),/not confirmed/);
  fs.writeFileSync(f.file,JSON.stringify({...original,port:1}));await assert.rejects(f.client.readState(),/invalid local connection/);assert.equal(f.commands.length,0);
});
test('the standalone SDK plugin writes a native readout and routes light rotation while FFB press stays read-only',async t=>{
  const f=await fixture(t);f.state.iracing.connected=false;
  const host=new WebSocketServer({host:'127.0.0.1',port:0});await once(host,'listening');const osd=path.join(f.directory,'osd.json');
  const child=spawn(process.execPath,[path.join(__dirname,'plugin.cjs'),'-port',String(host.address().port),'-pluginUUID','com.kylemcd.masterhubknobs.sdPlugin','-registerEvent','registerPlugin'],{env:{...process.env,KPM_STREAM_DECK_CONNECTION:f.file,MASTERHUB_KNOB_OSD_FILE:osd},windowsHide:true,stdio:['ignore','ignore','pipe']});
  let errors='';child.stderr.on('data',chunk=>{errors+=chunk.toString();});
  t.after(()=>{child.kill();for(const c of host.clients)c.terminate();host.close();});
  const [socket]=await once(host,'connection');await once(socket,'message');
  const context='mh-0202-fixture.Wave Link.Encoder.0.0',action='com.kylemcd.masterhubknobs.lighting';
  const send=(event,kind=action,ctx=context,payload={})=>socket.send(JSON.stringify({event,action:kind,context:ctx,payload}));
  send('willAppear',action,context,{settings:{lightingProfileId:'main',lightingDeviceId:'desk',stepPercent:5}});
  send('dialRotate',action,context,{ticks:1});
  async function packet(label,value){const until=Date.now()+4000;let last;while(Date.now()<until){try{const p=JSON.parse(fs.readFileSync(osd));last={label:p.label,value:p.value};if(p.label===label&&p.value===value)return p;}catch{}await new Promise(r=>setTimeout(r,20));}throw Error('Missing standalone knob readout '+JSON.stringify({label,value,last,errors}));}
  const light=await packet('Sim lights',25),png=Buffer.from(light.image.split(',')[1],'base64');assert.equal(png.readUInt32BE(16),240);assert.equal(png.readUInt32BE(20),240);
  const ffb='com.kylemcd.masterhubknobs.ffb',ffbContext='mh-0202-fixture.Wave Link.Encoder.2.0';send('willAppear',ffb,ffbContext,{settings:{stepNm:1}});send('dialDown',ffb,ffbContext);await packet('FFB strength','NO SIM');assert.equal(f.commands.length,1);
});
