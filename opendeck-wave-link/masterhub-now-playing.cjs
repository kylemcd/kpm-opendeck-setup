'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { renderMasterhubMusicReadout } = require('./masterhub-music-renderer.cjs');

/** Keep the idle song image separate from transient readouts; heartbeats rewrite only a small lease file. */
function createNowPlayingPublisher({ directory = path.join(process.env.LOCALAPPDATA, 'opendeck'), now = Date.now } = {}) {
  let signature = '', imageId = '', lastSentAt = 0;
  function write(name, value) {
    fs.mkdirSync(directory, { recursive: true });
    const file = path.join(directory, name), temporary = file + '.' + process.pid + '.tmp';
    fs.writeFileSync(temporary, JSON.stringify(value)); fs.renameSync(temporary, file);
  }
  return packet => {
    const at = now();
    if (packet.sentAt < lastSentAt) return true;
    lastSentAt = packet.sentAt || at;
    if (packet.playbackState !== 'playing') {
      write('masterhub-now-playing-lease.json', { active: false, id: '', expiresAt: at }); return true;
    }
    if (!packet.heartbeat) {
      const media = { operation: 'nowplaying', title: packet.title, artist: packet.artist || '', artwork: packet.artwork || '' };
      const next = JSON.stringify(media);
      if (next !== signature) {
        const image = renderMasterhubMusicReadout(media);
        imageId = 'music-' + createHash('sha256').update(next).digest('hex');
        write('masterhub-now-playing.json', { id: imageId, createdAt: at, expiresAt: at + 8000, image });
        signature = next;
      }
    }
    if (!imageId) return false;
    write('masterhub-now-playing-lease.json', { active: true, id: imageId, expiresAt: Math.min(at + 8000, packet.expiresAt) });
    return true;
  };
}
module.exports = { createNowPlayingPublisher };
