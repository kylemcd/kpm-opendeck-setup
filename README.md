# KPM OpenDeck setup

[HubDeck migration](hubdeck/README.md) covers the Racing Desk layout, MasterHUB controls and the patched Windows host.

OpenDeck and Cooler Master MasterHUB plugins, layout templates, and restore tools. The source includes the Wave Link integration, FFB and lighting knobs, page dial, music feedback, and program launch controls.

## What is included

| Folder | Contents |
| --- | --- |
| `opendeck-wave-link` | Wave Link 3 controls, paired horizontal/vertical faders, meters, LED feedback, music readouts |
| `opendeck-masterhub-controls` | Archived knob implementation, excluded from setup and installation |
| `opendeck-xl-migration/OpenDeck` | Modified OpenDeck source, including rotation and persistent page dial support |
| `opendeck-xl-migration/programs-plugin` | Tap to open, hold to quit, and Windows helper source |
| `config/templates` | Portable layouts with environment placeholders and installed-plugin icon references |
| `patches/ampdeck` | Version-checked Plex sign-in and music feedback patches |
| `streamerbot` | Custom actions and editable C# source |
| `scripts` | Local setup, backup, restore, and privacy checks |

Exact personal exports, copied artwork, runtime credentials, compiled files, dependencies, and old migration installers are excluded. Keep an exact private backup separately for a faithful restore of custom icons and legacy profiles.

## Machine configuration

Requires Windows and Node.js 20 or newer. Install the third-party plugins listed in `docs/plugin-inventory.json` from their authors. The OpenDeck fork builds separately with Deno, Rust, and Tauri tooling described in its README.

```powershell
Copy-Item .env.example .env.local
node scripts/configure-machine.cjs
```

Review `.env.local`. It supplies device IDs, Wave Link targets, lighting targets, monitors, app paths, service URLs, and account names. Values are read as data and never executed as shell commands. Process environment variables override the local file. The file is ignored by Git. Keep tokens and passwords in the apps' own local settings.

`configure-machine` reads existing OpenDeck profiles to discover assignments. Review its choices if multiple devices or monitors match. To read channel and mix IDs from a running Wave Link instance after installing dependencies, add `--wave-link`. Discovery writes local project files only.

For a new PC without existing profiles, fill the device IDs and desired targets manually. Some lighting and account bindings cannot be discovered until those apps are configured. Remove unwanted controls from the templates if you do not use those services.

## Build and restore

Import Wave Link artwork from your installed official plugin or existing custom plugin. It is copied to an ignored local cache and is not redistributable as part of this repository.

```powershell
npm run setup
node scripts/configure-machine.cjs --wave-link
node opendeck-wave-link/build-plugin.cjs
powershell -File scripts/build-program-control.ps1
powershell -File scripts/build-masterhub-driver.ps1
npm test
npm run restore:preview
```

`npm run setup` imports artwork and installs locked Node dependencies without lifecycle scripts. You can pass an extracted official Wave Link plugin folder to `scripts/bootstrap-local-assets.cjs` separately. Use Sim Kit’s OpenDeck plugin 0.2.72.0 or later for the two native knob actions. Keep the OpenDeck page-dial helper for their three-second readouts.

Close OpenDeck and its helpers before installing or restoring:

```powershell
node scripts/install-local-plugins.cjs
node scripts/restore-config.cjs --apply
```

The restore validates all required bindings before writing. Existing files and images are backed up under `KPM_BACKUP_DIR`; existing login credentials are preserved. New installations still need account sign-in. Public templates generate the original dial graphics from vector source. Other button icons use installed-plugin references; exact personal app artwork belongs in your private backup.

For an exact private snapshot, set `KPM_PRIVATE_CONFIG_DIR` to a private folder containing `restore-manifest.json`, `current`, `legacy`, and `images`. Preview with `node scripts/restore-config.cjs --private`; add `--apply` to restore. Historical profiles require `--include-legacy` as well.

Streamer.bot actions have a separate preview/apply tool, `scripts/restore-streamerbot.cjs`. It renders the configured account and application values into the local action code, preserving unrelated actions. Set `KPM_STREAM_STATUS_ART_DIR` in `.env.local` before restoring actions, or in the Streamer.bot process environment, to reuse private stream-status images; otherwise the status button uses text. The version-checked Ampdeck patch tool is `scripts/apply-ampdeck-patches.cjs`. Both tools require the corresponding app to be closed before applying.

## Controls

Main pages are Racing, Streaming, Audio, Replay, Programs, and Tools, with folders for racing extras, cameras, and stream levels. The screen dial turns pages and briefly shows control changes. While music plays it returns to album art; otherwise it returns to the page icon.

Five faders control Game, Chat, Music, Browser, and Microphone. The microphone affects all configured mixes. The yellow knob controls FFB, the green knob skips tracks and toggles playback, and the blue knob controls the desk lights. Each click changes desk brightness by 5 percentage points or FFB strength by one SimHub step. Press blue to toggle power or yellow to display strength. Configure FFB Increase and FFB Decrease in SimHub Control Mapper on port 8888. Private restores translate legacy knob actions without modifying the snapshot.

The Program action has an installed-program dropdown. Existing buttons retain their application selection. Tap opens or focuses the selected app; holding for one second and releasing quits it. Refresh the installed-program list after installing an app. The catalog stays local and is excluded from Git.

The MasterHUB faders use physical positions, with pending movements replaced by the latest position during fast sweeps. The lower stop sets exactly 0%. This requires the patched native driver described in `patches/masterhub-absolute-faders/README.md` and `absoluteFaders: true` in the local lighting configuration.

The physical fader colors are Game red, Chat purple, Music green and Browser orange. Fader volume popups use the same colors. The FFB and lighting knobs use vivid yellow and sky blue, with matching Sim Kit readout accents. These colors are in `opendeck-wave-link/masterhub-lighting.example.json`.

In Wave Link, Chat and Browser use **Standard app icon** in each channel's icon menu. Chat shows Discord; Browser shows Firefox and VLC when both are assigned. Configure this in Wave Link after a restore; the app's private settings and icon catalog are not included here.

## Publishing checks

Run `npm test` and `npm run check:private` after staging changes. The privacy check reads the Git index, checks local credential and machine values, and rejects private exports, copied artwork caches, and embedded image blobs. This is a focused check, not a guarantee that every possible secret will be recognized.

Original KPM code uses MIT. OpenDeck remains GPL-3.0-or-later. Ampdeck-derived patches retain its MIT notice. See `THIRD_PARTY_NOTICES.md` for scope and asset exclusions.
