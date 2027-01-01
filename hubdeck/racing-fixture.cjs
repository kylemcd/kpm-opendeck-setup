'use strict';
// Test double for Sim Kit and Windows Mover. No devices or external applications.
if(!process.env.HUBDECK_AUTOMATION) process.exit(1);
const fs=require('node:fs');
const ws=new WebSocket('ws://127.0.0.1:'+Number(process.env.HUBDECK_PORT));
const send=m=>ws.send(JSON.stringify(m));
ws.onopen=()=>send({event:'register',plugin:process.env.HUBDECK_PLUGIN,token:process.env.HUBDECK_TOKEN});
ws.onmessage=e=>{
  const {event,action,context}=JSON.parse(e.data);
  fs.appendFileSync('fixture.ndjson',JSON.stringify({event,action,context})+'\n');
  if(event==='willAppear' && context==='knobs.2') {
    send({event:'sdFeedback',context,feedback:{value:'12.7 Nm',indicator:13}});
  }
};
ws.onclose=()=>process.exit(0);
