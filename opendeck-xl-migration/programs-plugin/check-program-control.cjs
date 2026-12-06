const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const executable = path.join(__dirname, 'ProgramFixture.exe');
const settings = { executable, processPaths: [executable], arguments: '--minimized' };
const helper = (operation, config = settings) => JSON.parse(execFileSync(path.join(__dirname, 'ProgramControl.exe'), [operation], { input: JSON.stringify(config), encoding: 'utf8', windowsHide: true, timeout: 12000 }));
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function main() {
  // Only disposable fixtures are opened or closed. No user application is quit.
  const other = path.join(__dirname, 'UnrelatedFixture.exe');
  fs.copyFileSync(executable, other);
  const unrelated = spawn(other, [], { windowsHide: true, stdio: 'ignore' });
  try {
    const launch = helper('launch');
    console.log('Verified fixture launch response.');
    assert.equal(launch.ok, true, 'Launching the minimized app must restore and focus it');
    const first = helper('status');
    assert.equal(first.processes, 1);
    assert.equal(first.minimized, false);
    assert.equal(first.foreground, true);
    assert.equal(helper('launch').operation, 'focused');
    console.log('Verified existing window focus response.');
    const second = helper('status');
    assert.deepEqual(second.processIds, first.processIds, 'A running app must be reused, not launched twice');
    assert.equal(helper('quit').ok, true);
    console.log('Verified targeted quit response.');
    assert.equal(helper('status').processes, 0);
    assert.equal(unrelated.exitCode, null, 'Quitting the selected executable must leave other applications alone');
    assert.equal(helper('launch', { ...settings, arguments: '--cancel-close' }).ok, true);
    console.log('Opened close-cancel fixture.');
    for (let retry = 0; retry < 20 && helper('status').windows === 0; retry++) await pause(200);
    assert.equal(helper('status').windows, 1, 'The close-cancel fixture must have finished opening');
    const declined = helper('quit');
    assert.equal(declined.ok, false, 'A visible app that cancels close must not be killed');
    assert.equal(helper('status').processes, 1);
    console.log('PASS: launch, minimized restore, foreground activation, no duplicate process, targeted quit, and canceled-close preservation.');
  } finally {
    unrelated.kill();
    // The fixture has no data. This cleanup only targets its exact executable path.
    if (helper('status').processes) {
      for (const id of helper('status').processIds) { try { process.kill(id); } catch {} }
    }
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
