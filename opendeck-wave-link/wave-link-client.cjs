'use strict';
const { EventEmitter } = require('node:events');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const WebSocket = require('ws');

/** Connects to Wave Link's local JSON-RPC server; reads its current port after every restart. */
class WaveLinkConnection extends EventEmitter {
  constructor(portOverride) {
    super(); this.portOverride = portOverride; this.pendingRequests = new Map(); this.nextRequestId = 0;
    this.socket = null; this.connecting = null;
  }
  async connectWaveLink() {
    if (this.socket?.readyState === WebSocket.OPEN) return;
    if (this.connecting) return this.connecting;
    this.connecting = (async () => {
      const port = this.portOverride || JSON.parse(readFileSync(join(process.env.LOCALAPPDATA,
        'Packages', 'Elgato.WaveLink_g54w8ztgkx496', 'LocalState', 'ws-info.json'), 'utf8')).port;
      if (!Number.isInteger(Number(port)) || port < 1 || port > 65535) throw new Error('Wave Link discovery: invalid local port');
      const socket = new WebSocket(`ws://127.0.0.1:${port}`, { origin: 'streamdeck://', handshakeTimeout: 3000 });
      this.socket = socket;
      socket.on('message', bytes => {
        let message; try { message = JSON.parse(bytes.toString()); } catch { return; }
        const request = this.pendingRequests.get(message.id);
        if (request) {
          this.pendingRequests.delete(message.id); clearTimeout(request.timeout);
          if (message.error) request.reject(new Error(`Wave Link RPC ${request.method}: ${message.error.message || message.error.code}`));
          else request.resolve(message.result);
        } else if (message.method) this.emit('notification', message);
      });
      socket.on('error', () => {});
      socket.on('close', () => {
        if (this.socket !== socket) return;
        for (const request of this.pendingRequests.values()) { clearTimeout(request.timeout); request.reject(new Error('Wave Link connection closed')); }
        this.pendingRequests.clear(); this.emit('disconnected');
      });
      await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
      const app = await this.callWaveLink('getApplicationInfo');
      if (app.appID !== 'EWL' || Number(app.interfaceRevision) < 2) {
        socket.close(); throw new Error('Wave Link connection: Wave Link 3 is required');
      }
      this.applicationInfo = app;
    })();
    try { return await this.connecting; } finally { this.connecting = null; }
  }
  callWaveLink(method, params = {}) {
    if (this.socket?.readyState !== WebSocket.OPEN) return Promise.reject(new Error('Wave Link is not connected'));
    const id = ++this.nextRequestId;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { this.pendingRequests.delete(id); reject(new Error(`Wave Link RPC timed out: ${method}`)); }, 5000);
      this.pendingRequests.set(id, { resolve, reject, timeout, method });
      this.socket.send(JSON.stringify({ jsonrpc: '2.0', id, method, params }), error => {
        if (!error) return;
        clearTimeout(timeout); this.pendingRequests.delete(id); reject(error);
      });
    });
  }
  async readWaveLinkState() {
    await this.connectWaveLink();
    const [channels, mixes, outputs, inputs] = await Promise.all([
      this.callWaveLink('getChannels'), this.callWaveLink('getMixes'),
      this.callWaveLink('getOutputDevices'), this.callWaveLink('getInputDevices'),
    ]);
    return { channels: channels.channels, mixes: mixes.mixes, outputDevices: outputs.outputDevices,
      mainOutput: outputs.mainOutput, inputDevices: inputs.inputDevices };
  }
  closeWaveLink() { this.socket?.close(); }
}
module.exports = { WaveLinkConnection };
