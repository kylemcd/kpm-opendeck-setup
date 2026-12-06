'use strict';
const http = require('node:http');
const { timingSafeEqual } = require('node:crypto');
const { publishDialReadout } = require('./masterhub-dial-osd.cjs');
const { isMusicArtwork } = require('./masterhub-music-renderer.cjs');
const { createNowPlayingPublisher } = require('./masterhub-now-playing.cjs');
const labels = { next: 'NEXT', previous: 'PREVIOUS', playpause: 'PLAY/PAUSE', playing: 'PLAYING', paused: 'PAUSED', offline: 'NOT PLAYING', nowplaying: 'NOW PLAYING' };

/** Accept bounded music display packets from the local browser plugin; never execute audio commands. */
async function startMasterhubReadoutBridge(config, publish = publishDialReadout, { publishNowPlaying = createNowPlayingPublisher() } = {}) {
  if (!/^[a-f0-9]{64}$/.test(config.key) || !Number.isInteger(config.port) || config.port < 0 || config.port > 65535) throw Error('MasterHUB readout bridge: invalid local configuration');
  const secret = Buffer.from(config.key);
  const server = http.createServer((request, response) => {
    const origin = request.headers.origin;
    if (origin) {
      let local = false;
      try { const url = new URL(origin); local = url.protocol === 'http:' && ['127.0.0.1', 'localhost', 'tauri.localhost'].includes(url.hostname); } catch {}
      if (!local) { response.writeHead(403).end(); return; }
      response.setHeader('Access-Control-Allow-Origin', origin); response.setHeader('Vary', 'Origin');
    }
    response.setHeader('Cache-Control', 'no-store');
    if (request.url !== '/music') { response.writeHead(404).end(); return; }
    if (request.method === 'OPTIONS') {
      response.setHeader('Access-Control-Allow-Methods', 'POST');
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Masterhub-Readout');
      response.writeHead(204).end(); return;
    }
    const key = Buffer.from(String(request.headers['x-masterhub-readout'] || ''));
    if (request.method !== 'POST' || key.length !== secret.length || !timingSafeEqual(key, secret)) { response.writeHead(403).end(); return; }
    const chunks = []; let size = 0;
    request.on('data', chunk => {
      size += chunk.length;
      if (size > 110000) { response.writeHead(413).end(); request.destroy(); return; }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (size > 110000) return;
      try {
        const packet = JSON.parse(Buffer.concat(chunks).toString('utf8')), remaining = packet.expiresAt - Date.now();
        if (!Object.hasOwn(labels, packet.operation) || typeof packet.detail !== 'string' || packet.detail.length > 160 || !Number.isFinite(remaining) || remaining <= 0 || remaining > (packet.background === true ? 8500 : 3500)) { response.writeHead(400).end(); return; }
        if (['title','artist','album'].some(key => packet[key] !== undefined && (typeof packet[key] !== 'string' || packet[key].length > 160)) || packet.artwork && !isMusicArtwork(packet.artwork) || packet.playbackState !== undefined && !['playing','paused','idle','stopped',''].includes(packet.playbackState)) { response.writeHead(400).end(); return; }
        if (packet.background === true) {
          if (packet.operation !== 'nowplaying' || !Number.isFinite(packet.sentAt) || packet.sentAt > Date.now() + 1000 || packet.playbackState === 'playing' && !packet.heartbeat && !packet.title) { response.writeHead(400).end(); return; }
          response.writeHead(publishNowPlaying(packet) ? 202 : 409).end(); return;
        }
        const music = packet.operation === 'offline' ? undefined : { operation: packet.operation, title: packet.title || packet.detail, artist: packet.artist || '', artwork: packet.artwork || '', playbackState: packet.playbackState || '' };
        const published = publish({ label: 'Music', value: labels[packet.operation], detail: packet.detail, color: [0, 220, 90], music }, { durationMs: Math.min(3000, remaining) });
        response.writeHead(published ? 202 : 503).end();
      } catch { response.writeHead(400).end(); }
    });
    request.on('error', () => {});
  });
  server.requestTimeout = 2000; server.headersTimeout = 3000; server.maxHeadersCount = 12;
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(config.port, '127.0.0.1', resolve); });
  return server;
}
module.exports = { startMasterhubReadoutBridge };
