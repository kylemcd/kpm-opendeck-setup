# MasterHUB Sim Kit knobs

Standalone OpenDeck plugin for the yellow FFB knob and blue lighting knob. Sim Kit must be running with its local Stream Deck API enabled. The plugin reads the local connection file and calls the API directly. It does not modify the stock Sim Kit plugin.

FFB rotation sends `iracing.ffb-increase` or `iracing.ffb-decrease` at one Nm per detent. Press displays the current value. When iRacing is disconnected it shows NO SIM and sends no FFB command. Lighting rotation changes brightness by five percentage points, and press toggles power. Lighting targets are configured in the inspector or portable profile templates.

Commands run serially without automatic retries. Confirmed values produce a three-second dial readout. Stale polls cannot overwrite a completed gesture. The persistent OpenDeck page-dial helper displays the readout and then returns to music or the page icon.

`npm ci --ignore-scripts` installs locked dependencies. `npm run build` generates the manifest/icons and copies four shared readout modules from `../opendeck-wave-link`. Installed runtime includes its own dependencies and does not require the Wave Link plugin. Follow the root README to install and restore assignments.

Run `npm test` for the HTTP/SDK tests. `check-inspector.cjs` is an optional headless UI check and requires Playwright. No live control changes are part of the default test suite.
