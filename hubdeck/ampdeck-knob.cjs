'use strict';
// Racing Desk already draws music on the round screen. A strip bitmap from
// AMPDeck on a screenless knob otherwise triggers an empty host caption.
module.exports = function adaptAmpDeck(source) {
  const signature='function setFeedback(context, payload) {';
  const guard="if (/^knobs\\.\\d+$/.test(context)) return; // Racing Desk owns the dial";
  if (source.includes(guard)) return source;
  if (source.split(signature).length!==2 || !source.includes('createMasterhubMusicFeedback')) {
    throw Error('Unexpected AMPDeck integration. Review its feedback handler before adapting.');
  }
  const newline=source.includes('\r\n')?'\r\n':'\n';
  return source.replace(signature,signature+newline+'        '+guard+newline);
};
