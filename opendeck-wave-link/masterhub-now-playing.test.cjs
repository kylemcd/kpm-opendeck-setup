const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createNowPlayingPublisher } = require('./masterhub-now-playing.cjs');

test('background heartbeats renew a small lease without rewriting album artwork and pause releases the display', () => {
  let clock = 1000;
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'masterhub-now-playing-'));
  const publish = createNowPlayingPublisher({ directory, now: () => clock });
  publish({ title: 'Song', artist: 'Artist', artwork: '', playbackState: 'playing', sentAt: 1000, expiresAt: 9000 });
  const file = path.join(directory, 'masterhub-now-playing.json'), lease = path.join(directory, 'masterhub-now-playing-lease.json');
  const image = JSON.parse(fs.readFileSync(file)); fs.utimesSync(file, 1, 1);
  clock = 3000; publish({ heartbeat: true, playbackState: 'playing', sentAt: 3000, expiresAt: 11000 });
  assert.equal(fs.statSync(file).mtimeMs, 1000, 'Unchanged artwork must not be rewritten on each heartbeat');
  assert.equal(JSON.parse(fs.readFileSync(lease)).expiresAt, 11000);
  publish({ playbackState: 'paused', sentAt: 3001, expiresAt: 11000 });
  assert.equal(JSON.parse(fs.readFileSync(lease)).active, false);
  publish({ title: 'New song', artist: 'Artist', playbackState: 'playing', sentAt: 3002, expiresAt: 11000 });
  assert.notEqual(JSON.parse(fs.readFileSync(file)).id, image.id);
  publish({ playbackState: 'paused', sentAt: 2000, expiresAt: 11000 });
  assert.equal(JSON.parse(fs.readFileSync(lease)).active, true, 'Delayed stale packets cannot cancel newer playback');
});
