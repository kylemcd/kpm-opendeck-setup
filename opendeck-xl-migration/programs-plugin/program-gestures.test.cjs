const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ProgramGestures } = require('./program-gestures.cjs');

test('short release launches once, while a held release quits without launching first', async () => {
  let clock = 0;
  const actions = [];
  const gestures = new ProgramGestures(async operation => actions.push(operation), () => clock);
  gestures.down('key', { longPress: 'quit' });
  clock = 200;
  await gestures.up('key');
  assert.deepEqual(actions, ['launch']);
  gestures.down('key', { longPress: 'quit' });
  clock = 1500;
  assert.deepEqual(actions, ['launch'], 'Holding must not launch before quitting');
  await gestures.up('key');
  await gestures.up('key');
  assert.deepEqual(actions, ['launch', 'quit']);
});
test('repeated keyDown cannot reset the hold, and changing pages cancels a pending press', async () => {
  let clock = 0;
  const actions = [];
  const gestures = new ProgramGestures(async operation => actions.push(operation), () => clock);
  gestures.down('key', { longPress: 'quit' });
  clock = 900;
  gestures.down('key', { longPress: 'quit' });
  clock = 1100;
  await gestures.up('key');
  assert.deepEqual(actions, ['quit']);
  gestures.down('key', { longPress: 'quit' });
  gestures.cancel('key');
  clock = 3000;
  await gestures.up('key');
  assert.deepEqual(actions, ['quit']);
});
