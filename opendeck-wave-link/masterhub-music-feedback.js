/* Browser-side gesture feedback for Ampdeck. This module runs inside its existing plugin scope. */
function createMasterhubMusicFeedback({ state, post, now = Date.now }) {
  let pending = null, previous = '', backgroundSignature = '', backgroundAt = 0;
  function title() { return String(state.currentTrack?.title || state.currentTrack?.name || 'Plexamp').slice(0, 160); }
  function media() {
    const track = state.currentTrack || {}, expectedArt = track.thumb || track.parentThumb || track.grandparentThumb;
    return { title: title(), artist: String(track.grandparentTitle || track.artist || '').slice(0, 160), album: String(track.parentTitle || track.album || '').slice(0, 160),
      artwork: !expectedArt || state.currentAlbumArtPath === expectedArt ? String(state.currentAlbumArt || '') : '', playbackState: state.playbackState || '' };
  }
  function publish(operation, detail) {
    if (!pending || now() >= pending.expiresAt) return;
    const music = media();
    const signature = JSON.stringify([operation, detail, music]);
    if (signature === previous) return;
    previous = signature;
    try { Promise.resolve(post({ operation, detail, ...music, expiresAt: pending.expiresAt })).catch(() => {}); } catch {}
  }
  function begin(context, operation) {
    if (!String(context).startsWith('mh-0202-')) return;
    pending = { operation, expiresAt: now() + 3000, initialTrack: title(), initialPlayback: state.playbackState }; previous = '';
    publish(operation, operation === 'next' || operation === 'previous' ? 'Plexamp' : title());
  }
  function refresh() {
    const music = media(), at = now();
    const playing = state.playbackState === 'playing' && Boolean(state.currentTrack);
    const signature = JSON.stringify([playing, music]);
    const changed = signature !== backgroundSignature;
    if (changed || playing && at - backgroundAt >= 2000) {
      backgroundSignature = signature; backgroundAt = at;
      const packet = { operation: 'nowplaying', background: true, heartbeat: !changed, detail: '', sentAt: at, expiresAt: at + 8000, playbackState: playing ? 'playing' : state.playbackState || 'stopped', ...(changed ? music : {}) };
      if (!playing) packet.playbackState = state.playbackState === 'playing' ? 'stopped' : state.playbackState || 'stopped';
      try { Promise.resolve(post(packet)).then(result => { if (result?.status === 409) backgroundSignature = ''; }).catch(() => { backgroundSignature = ''; }); } catch { backgroundSignature = ''; }
    }
    if (!pending || now() >= pending.expiresAt) return;
    if (pending.operation === 'playpause') {
      if (state.playbackState !== pending.initialPlayback && (state.playbackState === 'playing' || state.playbackState === 'paused')) publish(state.playbackState, title());
    } else publish(pending.operation, title());
  }
  return { begin, refresh };
}
if (typeof module !== 'undefined') module.exports = { createMasterhubMusicFeedback };
