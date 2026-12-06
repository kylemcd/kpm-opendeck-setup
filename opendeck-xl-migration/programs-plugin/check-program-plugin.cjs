const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { WebSocketServer } = require('ws');
async function main() {
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await new Promise(resolve => server.once('listening', resolve));
  const events = [];
  let client, child;
  const settings = { name: 'Temporary Programs fixture', executable: path.join(__dirname, 'ProgramFixture.exe'),
    processPaths: [path.join(__dirname, 'ProgramFixture.exe')], longPress: 'quit', holdMs: 1000 };
  const wait = async event => {
    const deadline = Date.now() + 12000;
    while (!events.includes(event) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 50));
    assert.ok(events.includes(event), 'Expected SDK event: ' + event);
    events.splice(events.indexOf(event), 1);
  };
  try {
    server.once('connection', socket => {
      client = socket;
      socket.on('message', raw => events.push(JSON.parse(raw.toString()).event));
    });
    child = spawn(process.execPath, [path.join(__dirname, 'plugin.cjs'), '-port', String(server.address().port), '-pluginUUID', 'com.kylemcd.programs.sdPlugin', '-registerEvent', 'registerPlugin'], { cwd: __dirname, windowsHide: true, stdio: 'ignore' });
    await wait('registerPlugin');
    const send = event => client.send(JSON.stringify({ event, action: 'com.kylemcd.programs.application', context: 'fixture.Default.Keypad.0.0', payload: { settings } }));
    send('willAppear');
    send('keyDown');
    send('keyUp');
    await wait('showOk');
    send('keyDown');
    await new Promise(resolve => setTimeout(resolve, 1100));
    send('keyUp');
    await wait('showOk');
    assert.ok(!events.includes('showAlert'));
    console.log('PASS: SDK registration, tap-to-launch, and held-release-to-quit through the real plugin and Windows helper.');
  } finally {
    if (child) child.kill();
    if (client) client.terminate();
    await new Promise(resolve => server.close(resolve));
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
