'use strict';
const { publishDialReadout } = require('./masterhub-dial-osd.cjs');

/** Show confirmed Sim Kit lighting brightness only during a physical knob gesture. */
function createLightingDialFeedback(publish = publishDialReadout, now = Date.now) {
  let until = 0, target = null, previous = '', mode = 'brightness';
  function observe(state) {
    if (!target || now() >= until) return;
    const profile = state?.lightingProfiles?.find(profile => profile.id === target.profileId);
    const light = target.deviceId ? profile?.devices?.find(device => device.id === target.deviceId) : profile;
    const available = Number.isFinite(light?.brightness);
    const percent = available ? Math.round(Math.max(0, Math.min(100, light.brightness))) : null;
    const value = available ? mode === 'power' ? percent > 0 ? 'ON' : 'OFF' : percent : 'OFFLINE';
    const unit = available ? mode === 'power' ? percent > 0 ? `${percent}%` : '' : '%' : '';
    const signature = JSON.stringify([value, unit, light?.name]);
    if (signature === previous) return;
    previous = signature;
    publish({ label: 'Sim lights', value, unit, detail: available ? light.name : 'Start Sim Kit', color: [60, 160, 255] });
  }
  return {
    begin(state, settings, gesture = 'brightness') {
      target = { profileId: settings.lightingProfileId, deviceId: settings.lightingDeviceId };
      mode = gesture;
      until = now() + 3000; previous = ''; observe(state);
    },
    observe,
    failure() {
      if (now() >= until) return;
      until = 0;
      publish({ label: 'Sim lights', value: 'CHECK SETUP', detail: 'Sim Kit could not apply it', color: [230, 90, 65] });
    }
  };
}
module.exports = { createLightingDialFeedback };
