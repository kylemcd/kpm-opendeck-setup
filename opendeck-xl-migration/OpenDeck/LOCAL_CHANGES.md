# Local changes

Modified by kylemcd, 2026-12-06; updated 2026-12-13. Base: nekename/OpenDeck commit `42d777df2a721ca29dca654cb100603e66627605`. OpenDeck and this modified copy remain GPL-3.0-or-later; see LICENSE.md.

The December 13 update incorporates upstream fixes for lock deadlocks, malformed WebSocket/asset requests, blocked plugin registrations, application watching, and shutdown. The package version remains 2.14.3 because these changes postdate the latest published release. Existing device rotation, encoder layouts, MasterHUB controls, and Starter Pack modifications are retained. The existing renderer already includes upstream's keypress transform reset, with additional balanced canvas save/restore handling.

Changes from the base:

- `src-tauri/src/shared.rs`, `store/mod.rs`, `src/lib/settings.ts`: per-device rotation settings.
- `src-tauri/src/encoder_layouts.rs`, `src/components/Key.svelte`, `src/lib/rendererHelper.ts`: encoder layout support, key images and rotation handling.
- `src/lib/rendererHelper.test.ts`: renderer regression coverage.
- Starter Pack `src/main.rs`, new `src/page_dial.rs`, new `src/dial_osd.rs`, `assets/manifest.json` and `assets/layouts/page-dial.json`: persistent MasterHUB page selection, native circular artwork, temporary dial feedback and music fallback.
- `package.json`, `deno.lock`: build/dependency adjustments.
- Starter Pack `build.ts`: use the existing Cargo lockfile when building bundled resources and isolate its Cargo target directory to avoid waiting on the parent host build's target lock.

Changed source files carry a dated notice. This file records the modified JSON and lockfiles as well. The source snapshot's hashes are recorded in the outer repository's `docs/opendeck-source.json`. Upstream authorship and license notices are retained.
