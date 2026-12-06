# OpenDeck layout and device support

`OpenDeck` contains the modified GPL source. See its `LOCAL_CHANGES.md` for the base and dated changes. Portable saved layouts now live in the root `config/templates` directory. Historical one-off migration installers and exact personal exports are kept privately.

The XL template uses a per-device 270-degree rotation. MasterHUB uses its own orientation. The page dial persists while the keypad changes pages, coalesces quick turns, follows folder navigation, and displays temporary audio, music, FFB, and lighting feedback.

The Programs plugin uses tap to open and hold to quit, with paths supplied through local machine configuration. Original window-layout and page-dial artwork is kept as editable SVG source under `button-artwork`. `dial-page-artwork.cjs` generates circular 240-pixel dial graphics directly from vectors.

App icons can be extracted locally after `scripts/configure-machine.cjs` renders `private/app-sources.json`. Run `extract-program-icons.ps1`, then `build-button-artwork.cjs`. Generated application artwork and extraction results remain ignored. Follow the root README for builds, plugin installation, and restoration.
