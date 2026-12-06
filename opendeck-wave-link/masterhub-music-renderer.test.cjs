const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Resvg } = require('@resvg/resvg-js');
const { renderMasterhubMusicReadout, isMusicArtwork } = require('./masterhub-music-renderer.cjs');
const artwork = 'data:image/png;base64,' + new Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><rect width="128" height="128" fill="#c82864"/></svg>').render().asPng().toString('base64');
function pixels(image) { return new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><image href="${image}" width="240" height="240"/></svg>`).render().pixels; }
const rgb = (bytes, x, y) => [...bytes.subarray((y * 240 + x) * 4, (y * 240 + x) * 4 + 3)];

test('native music images contain the album cover and distinguish play from pause without text labels', () => {
  const next = renderMasterhubMusicReadout({ operation: 'next', title: 'An unusually long song title that needs two lines', artist: 'Artist', artwork });
  assert.ok(next.length < 128000, 'Must fit the native dial packet reader');
  assert.deepEqual(rgb(pixels(next), 90, 60), [200, 40, 100]);
  const playing = pixels(renderMasterhubMusicReadout({ operation: 'playing', title: 'Song', artwork }));
  const paused = pixels(renderMasterhubMusicReadout({ operation: 'paused', title: 'Song', artwork }));
  assert.deepEqual(rgb(playing, 120, 80), [255,255,255], 'Play triangle occupies the center');
  assert.notDeepEqual(rgb(paused, 120, 80), [255,255,255], 'Pause bars leave the center clear');
  assert.deepEqual(rgb(paused, 106, 80), [255,255,255], 'Left pause bar remains visible');
  const idle = pixels(renderMasterhubMusicReadout({ operation: 'nowplaying', title: 'Song', artwork, playbackState: 'playing' }));
  assert.deepEqual(rgb(idle, 120, 80), [200,40,100], 'Idle cover art has no play or pause overlay');
  assert.deepEqual(rgb(idle, 178, 134), [16,27,22], 'Idle view has no skip badge');
});

test('album artwork rejects external locations, SVG and oversized raster dimensions', () => {
  assert.equal(isMusicArtwork(artwork), true);
  assert.equal(isMusicArtwork('https://example.com/cover.jpg'), false);
  assert.equal(isMusicArtwork('data:image/svg+xml;base64,PHN2Zy8+'), false);
  const oversized = Buffer.from(artwork.split(',')[1], 'base64'); oversized.writeUInt32BE(9999,16);
  assert.equal(isMusicArtwork('data:image/png;base64,' + oversized.toString('base64')), false);
});
