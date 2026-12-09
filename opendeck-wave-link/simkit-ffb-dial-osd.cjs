'use strict';
const { publishDialReadout } = require('./masterhub-dial-osd.cjs');

/** Format iRacing FFB strength using Sim Kit's 340 / max-force conversion, without Nm units. */
function formatFfbStrength(state) {
  const strength=state?.connected&&Number.isFinite(state.maxForceNm)&&state.maxForceNm>0?340/state.maxForceNm:null;
  return strength!==null&&Number.isFinite(strength)?strength.toFixed(1):'NO SIM';
}

/** Show confirmed Sim Kit force-feedback telemetry only during a physical FFB adjustment. */
function createFfbDialFeedback(publish = publishDialReadout, now = Date.now) {
  let until = 0, previous = '';
  const observe = state => {
    if (now() >= until) return;
    const value = formatFfbStrength(state);
    const available = value !== 'NO SIM';
    if (value === previous) return;
    previous = value;
    publish({ label: 'FFB strength', value, unit: '', detail: available ? 'Sim Kit' : 'Start an iRacing session', color: [255, 215, 0] });
  };
  return {
    begin(state) { until = now() + 3000; previous = ''; observe(state); },
    observe,
    failure() {
      if (now() >= until) return;
      if (previous === 'NO SIM') return;
      previous = 'failure'; until = 0;
      publish({ label: 'FFB strength', value: 'CHECK SETUP', detail: 'Sim Kit could not apply it', color: [230, 90, 65] });
    },
  };
}
module.exports = { createFfbDialFeedback, formatFfbStrength };
