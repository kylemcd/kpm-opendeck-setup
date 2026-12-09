# MasterHUB Sim Kit knobs

Standalone OpenDeck plugin for the yellow FFB knob and blue lighting knob. Sim Kit must be running with its local Stream Deck API enabled. The plugin reads the local connection file and calls the API directly. It does not modify the stock Sim Kit plugin.

FFB rotation uses the same SimHub Control Mapper roles as the Sim Kit FFB buttons: `FFB Increase` clockwise and `FFB Decrease` counterclockwise, on port 8888. SimHub must be running with those roles mapped to iRacing's normal FFB controls. Each detent sends one native adjustment by default. The inspector sets the number of steps per detent; the existing `stepNm` settings key is retained for compatibility.

The knob and temporary dial popup show FFB Strength to one decimal place, using the same `340 / maxForceNm` conversion as Sim Kit. Press displays the current strength. The knob does not send the SDK MaxForce override that locked the in-game Strength slider. Every Control Mapper tap includes the required empty `lease` field. When iRacing is disconnected it shows NO SIM and sends no FFB command.

Lighting rotation changes brightness by five percentage points, and press toggles power. Lighting targets are configured in the inspector or portable profile templates.

Commands run serially without automatic retries. Confirmed values produce a three-second dial readout. Stale polls cannot overwrite a completed gesture. The persistent OpenDeck page-dial helper displays the readout and then returns to music or the page icon.

`npm ci --ignore-scripts` installs locked dependencies. `npm run build` generates the manifest/icons and copies four shared readout modules from `../opendeck-wave-link`. Installed runtime includes its own dependencies and does not require the Wave Link plugin. Follow the root README to install and restore assignments.

Run `npm test` for the HTTP/SDK tests. `check-inspector.cjs` is an optional headless UI check and requires Playwright. No live control changes are part of the default test suite.
