'use strict';

/** Open or quit on release, so holding never launches the application first. */
class ProgramGestures {
  constructor(perform, now = () => performance.now()) {
    this.perform = perform;
    this.now = now;
    this.pressed = new Map();
    this.busy = new Set();
  }
  down(context, settings) {
    if (!this.pressed.has(context) && !this.busy.has(context)) this.pressed.set(context, { at: this.now(), settings });
  }
  cancel(context) { this.pressed.delete(context); }
  async up(context) {
    const press = this.pressed.get(context);
    this.pressed.delete(context);
    if (!press || this.busy.has(context)) return;
    const held = this.now() - press.at >= (press.settings.holdMs || 1000);
    const operation = held && press.settings.longPress === 'quit' ? 'quit' : 'launch';
    this.busy.add(context);
    try { return await this.perform(operation, press.settings, context); }
    finally { this.busy.delete(context); }
  }
}
module.exports = { ProgramGestures };
