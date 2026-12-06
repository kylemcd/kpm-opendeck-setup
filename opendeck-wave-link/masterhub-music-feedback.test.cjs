const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createMasterhubMusicFeedback } = require('./masterhub-music-feedback.js');

test('song and play/pause feedback follows knob gestures without extending the three-second deadline', () => {
  let clock = 1000; const packets = [], state = { playbackState: 'playing', currentTrack: { title: 'Old song' } };
  const feedback = createMasterhubMusicFeedback({ state, post: packet => packets.push(packet), now: () => clock });
  feedback.begin('sd-other', 'next'); assert.equal(packets.length, 0);
  feedback.begin('mh-0202-device.Wave Link.Encoder.1.0', 'next');
  clock = 1300; state.currentTrack.title = 'New song'; feedback.refresh(); feedback.refresh();
  assert.deepEqual(packets.filter(p => !p.background).map(p => [p.operation, p.detail, p.expiresAt]), [['next', 'Plexamp', 4000], ['next', 'New song', 4000]]);
  clock = 2000; feedback.begin('mh-0202-device.Wave Link.Encoder.1.0', 'playpause'); feedback.refresh();
  assert.equal(packets.at(-1).operation, 'playpause', 'Do not report the pre-command playing state as the result');
  state.playbackState = 'paused'; feedback.refresh();
  assert.equal(packets.at(-1).operation, 'paused'); assert.equal(packets.at(-1).expiresAt, 5000);
  clock = 5000; state.playbackState = 'playing'; feedback.refresh(); assert.equal(packets.filter(p => !p.background).length, 4);
});

test('music becomes the idle screen without touching a knob, renews its lease, and clears on pause', () => {
  let clock = 1000; const packets = [], state = { playbackState: 'playing', currentTrack: { title: 'Song', artist: 'Artist' } };
  const feedback = createMasterhubMusicFeedback({ state, post: packet => packets.push(packet), now: () => clock });
  feedback.refresh(); feedback.refresh();
  assert.equal(packets.length, 1); assert.equal(packets[0].background, true); assert.equal(packets[0].title, 'Song');
  clock = 3000; feedback.refresh();
  assert.equal(packets.at(-1).heartbeat, true); assert.equal(packets.at(-1).artwork, undefined);
  state.playbackState = 'paused'; feedback.refresh();
  assert.equal(packets.at(-1).playbackState, 'paused');
  assert.ok(packets.every(p => p.background), 'Idle updates never publish transient control notifications');
});

test('readout transport failures cannot prevent a music control from continuing', async () => {
  const feedback = createMasterhubMusicFeedback({ state: {}, post: () => Promise.reject(Error('offline bridge')) });
  assert.doesNotThrow(() => feedback.begin('mh-0202-device', 'previous'));
  await new Promise(resolve => setImmediate(resolve));
});

test('new song metadata never uses a previous album cover, and late artwork refreshes the same popup', () => {
  const packets = [], state = { currentTrack: { title: 'New song', grandparentTitle: 'New artist', parentTitle: 'New album', thumb: '/new-cover' }, currentAlbumArt: 'old-art', currentAlbumArtPath: '/old-cover' };
  const feedback = createMasterhubMusicFeedback({ state, post: packet => packets.push(packet), now: () => 1000 });
  feedback.begin('mh-0202-device', 'next');
  assert.equal(packets[0].artwork, ''); assert.equal(packets[0].artist, 'New artist'); assert.equal(packets[0].album, 'New album');
  state.currentAlbumArt = 'new-art'; state.currentAlbumArtPath = '/new-cover'; feedback.refresh();
  assert.equal(packets.at(-1).artwork, 'new-art'); assert.equal(packets.at(-1).title, 'New song');
  assert.equal(packets.at(-1).expiresAt, 4000);
});
