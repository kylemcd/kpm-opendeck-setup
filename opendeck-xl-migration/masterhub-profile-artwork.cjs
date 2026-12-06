const fs = require('node:fs');
const path = require('node:path');

/** Stages a moved MasterHUB key's saved artwork and rewrites its nested keypad contexts. */
function createMasterhubArtworkRelocator({ config, stage, keypad }) {
  const images = [];
  function relocateMasterhubKey(instance, fromPage, toPage, position, sourceKeypad = keypad) {
    const result = structuredClone(instance);
    function visit(key) {
      const previous = key.context; key.context = `Keypad.${position}.${previous.split('.').at(-1)}`;
      for (const state of [...key.states, ...key.action.states]) for (const field of ['image', 'image_override']) {
        const image = state[field];
        if (!image || !/^\d+(?:-user)?\.(png|svg|jpe?g)$/.test(image)) continue;
        const relative = path.join('images', keypad, toPage, key.context, image);
        const destination = path.join(stage, relative); fs.mkdirSync(path.dirname(destination), { recursive: true });
        fs.copyFileSync(path.join(config, 'images', sourceKeypad, fromPage, previous, image), destination); images.push(relative);
      }
      for (const child of key.children || []) visit(child);
    }
    visit(result); return result;
  }
  return { relocateMasterhubKey, images };
}
module.exports = { createMasterhubArtworkRelocator };
