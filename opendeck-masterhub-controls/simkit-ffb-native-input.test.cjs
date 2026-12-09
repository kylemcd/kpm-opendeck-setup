const test=require('node:test'),assert=require('node:assert/strict');
const {SimkitKnobControls}=require('./simkit-knob-controls.cjs');
const {SimkitKnobClient}=require('./simkit-knob-client.cjs');
test('FFB knob uses only native increase/decrease bindings and never takes SDK control of the wheel',async()=>{
 const commands=[],packets=[],state={iracing:{connected:true,maxForceNm:55.4}};
 const client={readState:async()=>state,execute:async command=>commands.push(command)};
 const controls=new SimkitKnobControls(client,{publish:p=>packets.push(p)});
 await controls.gesture('ffb',{stepNm:1},{ticks:-1});
 await controls.gesture('ffb',{stepNm:1},{ticks:2});
 assert.deepEqual(commands,[
  {action:'simhub.role',role:'FFB Decrease',port:8888,phase:'tap',lease:''},
  {action:'simhub.role',role:'FFB Increase',port:8888,phase:'tap',lease:''},
  {action:'simhub.role',role:'FFB Increase',port:8888,phase:'tap',lease:''}]);
 await controls.gesture('ffb',{stepNm:1},{press:true});assert.equal(commands.length,3);
 assert.equal(packets.at(-1).value,'6.1');
 assert.equal(packets.at(-1).label,'FFB strength');assert.equal(packets.at(-1).unit,'');
});
test('knob client rejects both legacy SDK override commands before sending anything',async()=>{
 const client=new SimkitKnobClient();let requested=false;client.request=async()=>{requested=true};
 for(const action of ['iracing.ffb-increase','iracing.ffb-decrease'])await assert.rejects(client.execute({action,stepNm:1}),/unsupported action/);
 await assert.rejects(client.execute({action:'simhub.role',role:'Pit limiter',port:8888,phase:'tap'}),/unsupported FFB binding/);
 assert.equal(requested,false);
});
