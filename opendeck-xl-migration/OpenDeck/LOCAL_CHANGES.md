# Local changes

Modified by kylemcd, 2026-12-06; updated 2026-12-29. Base: nekename/OpenDeck commit `98943370a1ad807976b1752c426775962a4dba24`. OpenDeck and this modified copy remain GPL-3.0-or-later; see LICENSE.md.

OpenDeck 2.14.4 includes the December 13 upstream fixes for deadlocks, plugin registration, asset handling, shutdown and double rotation on keypress. This build retains the additional renderer save/restore logic, per-device settings, encoder layouts and custom Starter Pack. Both the host and bundled Starter Pack use the 2.14.4 release sources and lockfiles. The separately patched MasterHUB driver is unchanged.

Changes from the base:

- `src-tauri/src/shared.rs`, `store/mod.rs`, `src/lib/settings.ts`: per-device rotation settings.
- `src-tauri/src/encoder_layouts.rs`, `src/components/Key.svelte`, `src/lib/rendererHelper.ts`: encoder layout support, key images and rotation handling.
- `src/lib/rendererHelper.test.ts`: renderer regression coverage.
- Starter Pack `src/main.rs`, new `src/page_dial.rs`, new `src/dial_osd.rs`, `assets/manifest.json` and `assets/layouts/page-dial.json`: persistent MasterHUB page selection, native circular artwork, temporary dial feedback and music fallback.
- `package.json`, `deno.lock`: build/dependency adjustments.
- Starter Pack `build.ts`: use the existing Cargo lockfile when building bundled resources and isolate its Cargo target directory to avoid waiting on the parent host build's target lock.

Changed source files carry a dated notice. This file records the modified JSON and lockfiles as well. The source snapshot's hashes are recorded in the outer repository's `docs/opendeck-source.json`. Upstream authorship and license notices are retained.
