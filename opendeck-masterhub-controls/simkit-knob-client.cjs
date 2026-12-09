'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');

/** Reads Sim Kit's rotating local connection file on every request; credentials never enter profiles. */
class SimkitKnobClient {
  constructor({connectionFile, localAppData = process.env.LOCALAPPDATA} = {}) {
    this.files = connectionFile ? [connectionFile] : process.env.KPM_STREAM_DECK_CONNECTION ? [process.env.KPM_STREAM_DECK_CONNECTION]
      : [path.join(localAppData,'KPM Sim Kit/Data/stream-deck-connection.json'), path.join(localAppData,'KPM Sim Kit/stream-deck-connection.json'), path.join(localAppData,'KPM Sim Kit DEV/Data/stream-deck-connection.json')];
  }
  async connection() {
    for (const file of this.files) {
      let text;
      try { if ((await fs.stat(file)).size > 32768) throw Error('Sim Kit knobs: connection file is too large'); text = await fs.readFile(file,'utf8'); }
      catch(error) { if(error.code === 'ENOENT') continue; throw Error('Sim Kit knobs: cannot read the local connection'); }
      let value; try {value = JSON.parse(text);} catch {throw Error('Sim Kit knobs: invalid local connection');}
      if(value.version !== 1 || !Number.isInteger(value.port) || value.port < 1024 || value.port > 65535 || !/^[a-f0-9]{64}$/.test(value.token)) throw Error('Sim Kit knobs: invalid local connection');
      return value;
    }
    throw Error('Sim Kit knobs: start Sim Kit');
  }
  async request(command) {
    const connection = await this.connection();
    const response = await fetch(`http://127.0.0.1:${connection.port}/kpm-sim-kit/v1/${command ? 'actions/execute' : 'stream-deck/state'}`, {
      method:command ? 'POST' : 'GET', redirect:'error', signal:AbortSignal.timeout(command ? 12000 : 6500),
      headers:{'x-simkit-stream-deck':connection.token,'content-type':'application/json'}, ...(command ? {body:JSON.stringify(command)} : {}),
    });
    const chunks=[];let length=0;
    for await (const chunk of response.body) {length+=chunk.length;if(length>131072){throw Error('Sim Kit knobs: response is too large');}chunks.push(Buffer.from(chunk));}
    let value;try{value=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw Error('Sim Kit knobs: invalid host response');}
    if(!response.ok)throw Error('Sim Kit knobs: command was not confirmed');
    if(command && value.ok !== true)throw Error('Sim Kit knobs: command was not confirmed');
    if(!value || typeof value !== 'object' || Array.isArray(value))throw Error('Sim Kit knobs: invalid host response');
    return value;
  }
  readState() {return this.request();}
  async execute(command) {
    // Only these two knob functions may issue commands. A failed command is never retried.
    const allowed = ['simhub.role','lighting.brightness','lighting.power'];
    if(!allowed.includes(command.action))throw Error('Sim Kit knobs: unsupported action');
    if(command.action==='simhub.role'&&(!['FFB Increase','FFB Decrease'].includes(command.role)||command.port!==8888||command.phase!=='tap'||command.lease!==''))throw Error('Sim Kit knobs: unsupported FFB binding');
    return this.request(command);
  }
}
module.exports = {SimkitKnobClient};
