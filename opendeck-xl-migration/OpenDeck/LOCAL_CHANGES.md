# Local changes

Modified by kylemcd, 2026-12-06. Base: nekename/OpenDeck commit `010bee1affb28e02ba5bdb961a1785fd680391f8`. OpenDeck and this modified copy remain GPL-3.0-or-later; see LICENSE.md.

Changes from the base:

- `src-tauri/src/shared.rs`, `store/mod.rs`, `src/lib/settings.ts`: per-device rotation settings.
- `src-tauri/src/encoder_layouts.rs`, `src/components/Key.svelte`, `src/lib/rendererHelper.ts`: encoder layout support, key images and rotation handling.
- `src/lib/rendererHelper.test.ts`: renderer regression coverage.
- Starter Pack `src/main.rs`, new `src/page_dial.rs`, new `src/dial_osd.rs`, `assets/manifest.json` and `assets/layouts/page-dial.json`: persistent MasterHUB page selection, native circular artwork, temporary dial feedback and music fallback.
- `package.json`, `deno.lock`: build/dependency adjustments.

Changed source files carry a dated notice. This file records the modified JSON and lockfiles as well. The source snapshot's hashes are recorded in the outer repository's `docs/opendeck-source.json`. Upstream authorship and license notices are retained.
