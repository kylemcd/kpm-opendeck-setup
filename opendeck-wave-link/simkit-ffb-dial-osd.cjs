'use strict';
const { publishDialReadout } = require('./masterhub-dial-osd.cjs');

/** Show confirmed Sim Kit force-feedback telemetry only during a physical FFB adjustment. */
function createFfbDialFeedback(publish = publishDialReadout, now = Date.now) {
  let until = 0, previous = '';
  const observe = state => {
    if (now() >= until) return;
    const available = state?.connected && Number.isFinite(state.maxForceNm) && state.maxForceNm > 0;
    const value = available ? state.maxForceNm.toFixed(1) : 'NO SIM';
    if (value === previous) return;
    previous = value;
    publish({ label: 'Force feedback', value, unit: available ? 'Nm' : '', detail: available ? 'Sim Kit' : 'Start an iRacing session', color: [255, 215, 0] });
  };
  return {
    begin(state) { until = now() + 3000; previous = ''; observe(state); },
    observe,
    failure() {
      if (now() >= until) return;
      if (previous === 'NO SIM') return;
      previous = 'failure'; until = 0;
      publish({ label: 'Force feedback', value: 'CHECK SETUP', detail: 'Sim Kit could not apply it', color: [230, 90, 65] });
    },
  };
}
module.exports = { createFfbDialFeedback };
