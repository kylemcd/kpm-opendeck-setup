const fs=require('node:fs'),path=require('node:path');
// Shared source stays in one place. These are distribution copies, not edits to another plugin.
const shared=path.join(__dirname,'shared');fs.mkdirSync(shared,{recursive:true});
for(const file of ['simkit-ffb-dial-osd.cjs','simkit-lighting-dial-osd.cjs','masterhub-dial-osd.cjs','masterhub-music-renderer.cjs'])fs.copyFileSync(path.join(__dirname,'../opendeck-wave-link',file),path.join(shared,file));
const {renderDialReadout}=require('./shared/masterhub-dial-osd.cjs');
fs.mkdirSync(path.join(__dirname,'images'),{recursive:true});
for(const [name,color,label]of [['ffb',[255,215,0],'FFB'],['lighting',[60,160,255],'LIGHTS']])fs.writeFileSync(path.join(__dirname,'images',name+'.png'),Buffer.from(renderDialReadout({label,value:label,color}).split(',')[1],'base64'));
const prefix='com.kylemcd.masterhubknobs';
const manifest={Name:'MasterHUB Sim Kit Knobs',Description:'Independent force-feedback and lighting knobs with temporary dial readouts.',Author:'Kyle',Version:'1.0.0',UUID:prefix,SDKVersion:2,Software:{MinimumVersion:'6.5'},Nodejs:{Version:'20'},CodePath:'plugin.cjs',CodePathWin:'plugin.cjs',Icon:'images/ffb',Category:'MasterHUB Knobs',CategoryIcon:'images/ffb',OS:[{Platform:'windows',MinimumVersion:'10'}],Actions:[['ffb','Force Feedback Knob','Turn for stronger/weaker FFB. Press to show the value.'],['lighting','Sim Lights Knob','Turn for brightness. Press to toggle the selected lights.']].map(([id,name,tooltip])=>({UUID:prefix+'.'+id,Name:name,Tooltip:tooltip,Icon:'images/'+id,Controllers:['Encoder'],States:[{Image:'images/'+id,ShowTitle:false}],SupportedInMultiActions:false,PropertyInspectorPath:'inspector.html',Encoder:{layout:'$Round240'}}))};
fs.writeFileSync(path.join(__dirname,'manifest.json'),JSON.stringify(manifest,null,2));
console.log('Built standalone MasterHUB Sim Kit knob plugin');
