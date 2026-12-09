const test=require('node:test'),assert=require('node:assert/strict');
const {MasterhubAbsoluteFaders}=require('./masterhub-absolute-faders.cjs');
const context='mh-0200-fixture.Wave Link.Encoder.0.0',instance={context};
test('physical position replaces an unrelated software level instead of adding a relative delta',async()=>{
 let volume=0.9;const faders=new MasterhubAbsoluteFaders(async(_,percent)=>{volume=percent/100;});faders.register(instance);faders.position('mh-0200-fixture',0,30);await faders.idle();assert.equal(volume,0.3);
});
test('fast sweeps coalesce intermediate positions but always deliver the final exact zero',async()=>{
 let release;const blocked=new Promise(r=>release=r),writes=[];const faders=new MasterhubAbsoluteFaders(async(_,percent)=>{writes.push(percent);if(writes.length===1)await blocked;});faders.register(instance);
 for(const p of [70,80,92,100,61,27,1])faders.position('mh-0200-fixture',0,p);release();await faders.idle();assert.deepEqual(writes,[70,0]);
});
test('each fader has its own latest position and invalid input never changes audio',async()=>{
 const writes=[];const faders=new MasterhubAbsoluteFaders(async(i,p)=>writes.push([i.context,p]));faders.register(instance);faders.register({context:context.replace('.0.0','.1.0')});
 faders.position('mh-0200-fixture',0,99);faders.position('mh-0200-fixture',1,42);assert.equal(faders.position('mh-0200-fixture',1,101),false);await faders.idle();assert.deepEqual(writes.map(x=>x[1]),[100,42]);
});
