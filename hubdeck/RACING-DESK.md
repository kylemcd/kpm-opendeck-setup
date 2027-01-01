# Racing Desk plugin

This is a staged migration for an existing Racing Desk installation. The updater leaves the installed executable, settings, plugins and profile in place. It creates no background job.

## Build and test a release

Use PowerShell 7.4 or later in the setup repository's `hubdeck` directory. Install the same build tools as the original setup (Git, pnpm, Node 22+, stable Rust MSVC, Visual Studio C++ build tools and WebView2). The staging renderer uses `@resvg/resvg-js` from `../opendeck-wave-link/node_modules`. If missing, run `npm ci --prefix ../opendeck-wave-link` once.

```powershell
$root = Join-Path $env:LOCALAPPDATA 'RacingDeskBuilds'
$out = Join-Path $root (Get-Date -Format yyyyMMdd-HHmmss)
./update-racing.ps1 -Out $out -Cache "$root/cargo"
```

The script looks up the latest stable GitHub release. Use `-Tag v1.1.2` to select a tag. It checks the tag version and patch, builds the web interface, compiles stock and patched executables, and runs the Rust, Node and virtual tests. An optional `-StockExe` accepts a trusted official executable for that version instead of compiling the stock copy. The cache is for compiled dependencies. Use a separate cache for concurrent builds.

A successful run writes `passed.json` with the upstream commit and hashes. A conflict or failed test stops the run. Review changes to the affected Rust functions before updating `racing-host.patch` if it no longer applies. The generated `rebased.patch` is the diff against that release. Never combine it with the original full patch.

Each run creates private copies of profile settings, artwork, test tokens and logs. Keep this directory outside Git. No generated test profile should ever be installed.

## What runs where

| Component | Responsibility |
| --- | --- |
| Native Racing Desk plugin | Page order, parent navigation, home press, neighbor icons, current page, three-second return to media, temporary readouts, process indicators, the Windows Mover sequence, absolute faders and LED colors |
| HubDeck profile | Existing app shortcuts, double presses, local close helper, Sim Kit actions, Wave Link keys and rollers |
| Existing Wave Link plugin | Its local client, level meters, channel colors and readout renderer are reused by the Racing Desk faders |
| Small host patch | Keep off-page Sim Kit controls subscribed, forward Sim Kit encoder feedback to the native dial, restore fader hardware brightness on attachment |

All five physical faders use two-percentage-point steps. The bottom 0–1% maps to silence and 99–100% maps to full volume. Wave Link and the dial use the same rounded value. Existing mixer settings remain unchanged until a fader moves.

The plugin draws its own dial face on both Plain and Steel. It uses the profile's existing page marks and renders the current page between its neighbors. The original host's animated Steel selector and numeric readout styling are not reproduced. On stock HubDeck the custom Sim Kit feedback bridge, background subscriptions and hardware brightness correction are absent. Other deck controls continue through their original plugins.

Program images and process mappings are prepared when staging. Stage again after changing those keys, their artwork or the page list. A regular host update does not require regenerating them if the profile stays the same.

## Test boundaries

`test-racing.ps1` starts a separate automation instance with new data, private API ports, a virtual deck and no real device flag. It copies the layout and images, never the live plugins, API token or settings. The copy alone enables HubDeck's Run setting. Native test doubles receive the Sim Kit and Windows Mover messages. Test faders report positions and synthetic colors without connecting to audio. The HubDeck key uses page destinations during the gesture test so no application opens or closes. Process detection reads the Windows task list. The expected green dot depends on HubDeck running during the test.

Inspect `test-stock` and `test-hubdeck` for JPEGs and event logs. The simulated 12.7 Nm reading verifies the custom bridge and rendering. Hardware brightness, real meter levels, real Sim Kit telemetry, external app launches and window positioning still need a separate live trial.

## Later cutover

Keep the current installation running until a live trial is wanted. The release output contains a candidate `hubdeck.exe` and an `overlay` folder with the native plugin and the converted Racing Desk profile. If a local AMPDeck integration needs the knob fix, the overlay also includes its adapted plugin.js. This suppresses empty strip feedback that would briefly cover the album art. Keep the adapted file private because it can contain the local bridge credential. The overlay assumes the existing helper, app images, channel settings and other plugins remain installed. To regenerate it from a newer profile without rebuilding the host, run the following command with a fresh destination.

```powershell
node ./stage-racing.cjs "$env:APPDATA/dev.hubdeck.app" "$out/fresh-overlay"
```

For a planned trial, quit HubDeck and back up the current executable and full data directory before replacing the host and merging only the production overlay. Preserve the existing Wave Link integration. Page navigation and Windows Mover need **Let other programs run your controls and actions** under HubDeck's plugin settings. This host-wide option also lets other connected plugins and authorized local API clients invoke actions. Review installed plugins before enabling it. The updater does not change this option on the live installation.

Verify the hardware, mixer, Sim Kit and app shortcuts before adopting a release. To revert, quit the candidate and restore the backed-up executable, settings and profile together, removing the new plugin folder. Running a stock update over the candidate retains the plugin files but removes the three host fixes until a patched candidate is adopted.
