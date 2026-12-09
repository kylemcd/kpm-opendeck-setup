const test=require('node:test'),assert=require('node:assert/strict');
const {formatFfbStrength,createFfbDialFeedback}=require('./shared/simkit-ffb-dial-osd.cjs');
const {SimkitKnobControls}=require('./simkit-knob-controls.cjs');
test('knob screen and temporary dial popup show Sim Kit strength with no torque units',()=>{
 const state={connected:true,maxForceNm:34},packets=[];
 const controls=new SimkitKnobControls({}, {publish:()=>{}});controls.updateState({iracing:state});
 const knob=controls.description('ffb',{});createFfbDialFeedback(p=>packets.push(p)).begin(state);
 for(const view of [knob,packets[0]]){assert.equal(view.value,'10.0');assert.equal(view.label,'FFB strength');assert.equal(view.unit,'');}
 assert.equal(formatFfbStrength({connected:true,maxForceNm:68}),'5.0');
});
test('strength display keeps disconnected and invalid telemetry unavailable',()=>{
 for(const state of [null,{connected:false,maxForceNm:34},{connected:true,maxForceNm:0},{connected:true,maxForceNm:NaN}])assert.equal(formatFfbStrength(state),'NO SIM');
});
