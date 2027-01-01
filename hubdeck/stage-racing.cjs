'use strict';
// Produce an offline overlay. Never open the input tree for writing.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const {Resvg} = require('../opendeck-wave-link/node_modules/@resvg/resvg-js');
const manifest = require('./racing-desk/manifest.json');
const profileFile = 'profiles/racing-desk-masterhub.json';
const png = svg => 'data:image/png;base64,' + new Resvg(svg,{font:{loadSystemFonts:false,fontFiles:['arial.ttf','arialbd.ttf'].map(n=>path.join(process.env.WINDIR,'Fonts',n)),defaultFontFamily:'Arial'}}).render().asPng().toString('base64');
const esc = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

function stage(source, out, test = false) {
  assert(!fs.existsSync(out), 'Use a fresh staging directory');
  const live = path.resolve(process.env.APPDATA, 'dev.hubdeck.app').toLowerCase();
  for (const root of [live, path.resolve(source).toLowerCase(), path.resolve(__dirname,'..').toLowerCase()]) {
    assert(!path.resolve(out).toLowerCase().startsWith(root + path.sep), 'Stage outside the input tree and setup repository');
  }
  const read = file => JSON.parse(fs.readFileSync(path.join(source,file),'utf8'));
  function write(file,data) {
    const dest = path.join(out,file);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.writeFileSync(dest,JSON.stringify(data,null,2));
  }
  const profile = read(profileFile), b = profile.controls;
  const indicators = read('racing-programs.json'), art = read('racing-canvases.json');
  const {dialPages:order,parents} = b.dial.params;
  assert.equal(profile.id,'racing-desk-masterhub');
  assert.equal(order[0],'');
  const names = Object.fromEntries(profile.pages.map(p=>[p.id,p.name]));
  names['']='Racing';
  const pages = {};
  for (const [id,name] of Object.entries(names)) {
    const i = order.indexOf(parents[id]);
    assert(i>=0 && art.marks[id], 'Missing page artwork or parent');
    const side = step => art.marks[order[(i+step+order.length)%order.length]];
    pages[id] = png(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240">
      <circle cx="120" cy="120" r="120" fill="#16191f"/>
      <circle cx="120" cy="120" r="114" fill="none" stroke="#495260" stroke-width="2"/>
      <g opacity=".48"><image x="4" y="87" width="42" height="42" href="${side(-1)}"/>
      <image x="194" y="87" width="42" height="42" href="${side(1)}"/></g>
      <image x="55" y="39" width="130" height="130" href="${art.marks[id]}"/>
      <text x="120" y="195" font-family="Arial" font-size="21" font-weight="bold" fill="white" text-anchor="middle">${esc(name)}</text></svg>`);
  }
  b.dial.action = manifest.id+'/pages';
  b.dial.look.fit='fill'; b.dial.look.label='';
  const {mover} = require('./racing-desk/desk.cjs');
  const programs = {};
  for (const [context,key] of Object.entries(b)) {
    if (/^faders\.[0-4]$/.test(context) && key.action==='com.kylemcd.wavelink/com.kylemcd.wavelink.channel') {
      key.action = manifest.id+'/channel';
    }
    if (key.action==='core.multi' && key.params.steps?.length &&
        key.params.steps.every(s=>s.action===mover && !s.when && Number.isInteger(s.delay) && s.delay>=0)) {
      key.action=manifest.id+'/windows';
    }
    if (!/^rd05\/keys\.\d+$/.test(context)) continue;
    const target = key.action==='core.launch' ? key.params.target : key.action.endsWith('/net.simkit.streamdeck.application') ? 'simkit' : null;
    if (!target) continue;
    assert(indicators[target]?.length, 'Missing process mapping for '+context);
    let image = key.look.image;
    if (!image.startsWith('data:')) {
      assert(/^[\w-]+\.(svg|png|jpg)$/i.test(image));
      const type = {svg:'svg+xml',png:'png',jpg:'jpeg'}[image.split('.').pop()];
      image = 'data:image/'+type+';base64,'+fs.readFileSync(path.join(source,'images',image)).toString('base64');
    }
    if (image.startsWith('data:image/svg+xml;base64,')) image = png(Buffer.from(image.split(',')[1],'base64').toString());
    const on = png(`<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144">
      <image width="144" height="144" href="${image}"/>
      <circle cx="121" cy="23" r="17" fill="#14d970" stroke="#164731" stroke-width="2"/></svg>`);
    programs[context] = {processes:indicators[target],on};
  }
  const folder = path.join('plugins',manifest.id);
  fs.cpSync(path.join(__dirname,'racing-desk'),path.join(out,folder),{recursive:true});
  write(path.join(folder,'desk.json'),{pages,programs,test});
  if (test) {
    // Verify the real mappings, then use harmless page destinations to observe both gestures.
    const id='rd05/keys.14';
    assert.equal(b[id].action,'core.launch');
    assert.match(b[id].params.target,/hubdeck\.exe$/i);
    assert.equal(b[id+':double'].action,'core.run');
    assert.equal(b[id+':double'].params.args,'"hubdeck.exe"');
    Object.assign(b[id],{action:'core.page',params:{page:'rd02'}});
    Object.assign(b[id+':double'],{action:'core.page',params:{page:'rd03'}});
    // Stand-ins only. No installed plugin or external app is started by a test.
    for (const [id,actions] of [['com.barraider.windowsmover',['com.barraider.windowsmover']],
        ['net.simkit.streamdeck',['net.simkit.streamdeck.application','net.simkit.streamdeck.control','net.simkit.streamdeck.dial']]]) {
      const dir=path.join('plugins',id);
      write(path.join(dir,'manifest.json'),{id,name:id,version:'1.0.0',command:'node fixture.cjs',
        actions:actions.map(id=>({id,name:id,inputs:['press','turn']}))});
      fs.copyFileSync(path.join(__dirname,'racing-fixture.cjs'),path.join(out,dir,'fixture.cjs'));
    }
    fs.cpSync(path.join(source,'images'),path.join(out,'images'),{recursive:true});
    write('settings.json',{active:profile.id,fallback:profile.id,pinned:true,apiRun:true,
      onboarded:true,autostartOffered:true,checkUpdates:false,autoSwitch:false,motion:{page:false}});
  }
  // A Wave Link readout bridge already supplies Plexamp artwork. Reapply the
  // knob-only guard if a refreshed local AMPDeck copy lacks it.
  const amp=path.join('plugins','com.dreadheadhippy.ampdeckplus.sdPlugin','plugin.js');
  if (!test && fs.existsSync(path.join(source,amp))) {
    const original=fs.readFileSync(path.join(source,amp),'utf8');
    if (original.includes('createMasterhubMusicFeedback')) {
      const adapted=require('./ampdeck-knob.cjs')(original);
      if (adapted!==original) {
        fs.mkdirSync(path.dirname(path.join(out,amp)),{recursive:true});
        fs.writeFileSync(path.join(out,amp),adapted);
      }
    }
  }
  write(profileFile,profile);
}
module.exports=stage;
if (require.main===module) stage(process.argv[2],process.argv[3],process.argv.includes('--virtual'));
