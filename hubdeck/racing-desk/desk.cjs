'use strict';
const fs = require('node:fs'), path = require('node:path');
const {execFile} = require('node:child_process');
const root = path.resolve(__dirname,'../..');
const {createFaders} = require('./faders.cjs');

function navigate({dialPages,parents},page,ticks) {
  const i = Math.max(0,dialPages.indexOf(parents[page] ?? page));
  return dialPages[((i+ticks)%dialPages.length+dialPages.length)%dialPages.length];
}
function media(read,now) {
  const fresh = p => p?.expiresAt>now && p.expiresAt<=now+12000;
  const osd = read('masterhub-dial-osd.json');
  if (fresh(osd)) return osd.image;
  const lease = read('masterhub-now-playing-lease.json');
  if (!lease?.active || !fresh(lease)) return;
  const song = read('masterhub-now-playing.json');
  if (song?.id && song.id===lease.id) return song.image;
}
function reading({level,text='',control='',color}) {
  const ffb = control.startsWith('iracing.ffb-');
  if (!ffb && !Number.isFinite(level)) return;
  const raw = text.replace(/Nm\s*$/i,'').trim().replace(',','.');
  const n = ffb ? (raw ? Number(raw) : NaN) : level*100;
  const label = ffb ? (/Nm/i.test(text)?'FFB Nm':'FFB strength') : 'Brightness';
  const value = Number.isFinite(n) ? n.toFixed(ffb?1:0)+(ffb?'':'%') : 'NO SIM';
  const fill = /^#[a-f\d]{6}$/i.test(color) ? color : '#efba60';
  const amount = Math.max(0,Math.min(100,n||0));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240">
    <circle cx="120" cy="120" r="120" fill="#17191f"/>
    <circle cx="120" cy="120" r="108" stroke="#424550" stroke-width="9" fill="none"/>
    <circle cx="120" cy="120" r="108" stroke="${fill}" stroke-width="9" fill="none" stroke-dasharray="${amount*6.786} 680" transform="rotate(-90 120 120)"/>
    <g text-anchor="middle" font-family="Arial" fill="white"><text x="120" y="86" font-size="21">${label}</text>
    <text x="120" y="153" font-weight="bold" font-size="48">${value}</text></g></svg>`;
  return 'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64');
}
function packet(name) {
  try {
    const file=path.join(root,name);
    if (fs.statSync(file).size<=512000) return JSON.parse(fs.readFileSync(file,'utf8'));
  } catch {} // Missing or being replaced.
}
const mover='com.barraider.windowsmover/com.barraider.windowsmover';
function restoreWindows(steps,send,schedule=setTimeout) {
  let elapsed=0;
  if(!steps?.length || steps.some(s=>s.action!==mover || s.when || !Number.isInteger(s.delay) || s.delay<0)) return;
  for(const step of steps) {
    elapsed+=step.delay;
    schedule(()=>send({event:'run',action:mover,params:step.params}),elapsed);
  }
}
function start() {
  const cfg = require('./desk.json');
  const test = cfg.test || !!process.env.HUBDECK_AUTOMATION;
  const trace = (event,data={}) => {
    if (test) fs.appendFileSync(path.join(root,'events.ndjson'),JSON.stringify({event,...data})+'\n');
  };
  const ws = new WebSocket('ws://127.0.0.1:'+Number(process.env.HUBDECK_PORT));
  const send = msg => { if(ws.readyState===1) ws.send(JSON.stringify(msg)); };
  const setImage = (context,image) => send({event:'setImage',context,image});
  const faders = createFaders({test,root,send,trace});
  let active=false, page, lastImage, bannerUntil=0, feedback, lastKnob, lastScan=0, scanning=false;
  let pending=[], requested=false;
  const shown=new Map();
  function scan() {
    if(scanning || Date.now()-lastScan<1500) return;
    scanning=true;
    lastScan=Date.now();
    execFile(path.join(process.env.SystemRoot,'System32','tasklist.exe'),['/FO','CSV','/NH'],
      {windowsHide:true,timeout:4000,maxBuffer:4194304},(err,csv)=>{
        scanning=false;
        if(!active || page!=='rd05' || err) return;
        const names=new Set(Array.from(csv.matchAll(/^"([^"]+)"/gm),m=>m[1].toLowerCase()));
        for(const [id,key] of Object.entries(cfg.programs)) {
          const on=key.processes.some(name=>names.has(name.toLowerCase()));
          if(shown.get(id)===on) continue;
          if(on || shown.has(id)) setImage(id,on?key.on:null);
          shown.set(id,on);
          trace('indicator',{id,on});
        }
      });
  }
  function draw() {
    if(!active || page===undefined) return;
    const now=Date.now();
    if(page==='rd05') scan();
    const picture=feedback?.until>now ? feedback.image : now>=bannerUntil && media(packet,now);
    const image=/^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(picture) ? picture : cfg.pages[page];
    if(image && image!==lastImage) {
      setImage('dial',image);
      lastImage=image;
      trace('dial',{page,overlay:image!==cfg.pages[page]});
    }
  }
  function request() {
    if(active && !requested && ws.readyState===1) {
      requested=true;
      send({event:'getState'});
    }
  }
  function display(next) {
    if(page===next) return;
    if(page==='rd05') {
      for(const [id,on] of shown) if(on) setImage(id,null);
      shown.clear();
    }
    page=next;
    bannerUntil=Date.now()+3000;
    feedback=null;
    lastKnob=null;
    lastScan=0;
    lastImage=null;
  }
  function handle(m) {
    if(m.action==='windows' && m.event==='keyDown') return restoreWindows(m.settings.steps,send);
    if(m.action==='channel') return faders.handle(m);
    if(m.event==='error') { trace('error',{message:m.message}); console.error(m.message); return; }
    if(m.event==='encoderFeedback' && active) {
      if(m.touched) lastKnob=m.context;
      if(lastKnob!==m.context) return;
      const image=reading(m);
      if(image) { feedback={image,until:Date.now()+1500}; trace('feedback'); draw(); }
      return;
    }
    if(m.event==='state') {
      requested=false;
      if(!active || m.state.active!=='racing-desk-masterhub') { pending=[]; return; }
      display(m.state.page || '');
      if(pending.length) {
        for(const move of pending) display(move.event==='keyDown'?'':navigate(move.settings,page,move.ticks));
        pending=[];
        send({event:'run',action:'core.page',params:{page}});
        request();
      }
      draw();
      return;
    }
    if(m.context!=='dial' || m.action!=='pages') return;
    if(m.event==='willAppear') {active=true; request();}
    if(m.event==='willDisappear') {
      active=false; page=undefined; pending=[]; lastImage=null;
      for(const [key,on] of shown) if(on) setImage(key,null);
      shown.clear();
    }
    if(m.event==='dialRotate'||m.event==='keyDown') {trace('move',{ticks:m.ticks}); pending.push(m); request();}
  }
  ws.onopen=()=>send({event:'register',plugin:process.env.HUBDECK_PLUGIN,token:process.env.HUBDECK_TOKEN});
  ws.onmessage=e=>handle(JSON.parse(e.data));
  ws.onclose=()=>process.exit(0);
  ws.onerror=()=>process.exit(1);
  setInterval(request,350);
  setInterval(draw,125);
}
module.exports={navigate,media,reading,restoreWindows,mover};
if(require.main===module) start();
