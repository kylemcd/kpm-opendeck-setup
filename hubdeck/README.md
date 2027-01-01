# Racing Desk for HubDeck

This Windows setup moves the MasterHUB controls from OpenDeck to HubDeck. The Stream Deck XL stays in OpenDeck. HubDeck owns the hardware directly. Do not run both hardware drivers together.

## Plugin-based upgrades

[The Racing Desk plugin and update procedure](RACING-DESK.md) cover the separately tested migration. Use `update-racing.ps1` to build and test new releases privately. The remaining sections describe the original full-patch installation and its rollback path.

## Controls

The large dial uses HubDeck’s Next Page action with a custom rotation list and press shortcut. Turning from a child page starts from its parent. Turn the large dial to cycle through Racing, Streaming, Audio, Replay, Programs and Tools. Press to return to Racing. Predictions and Racing extras open from Racing, Cameras from Replay, and Stream levels from Streaming. Each child page has a return button. Predictions returns to Racing with a native page action. The original plugin’s picker-specific Back behavior is not part of that button.

The blue knob adjusts the configured Sim Kit light in five-point steps and toggles power on press. Green controls AMPDeck+ playback. Yellow adjusts FFB through the two existing SimHub roles and shows strength on press. Both Plain and Steel display FFB strength to one decimal place and brightness as a whole number. The dial then restores the active song or page selector. The five Wave Link faders use absolute positions. Two roller bindings adjust the saved mixes when their module is attached.

The Programs page keeps the official Sim Kit action in the first slot. The other 14 keys use HubDeck’s Open action with local shortcuts, executables or Windows Store IDs. The converter stores individual key pictures in the HubDeck images directory. The custom Programs plugin and its hold-to-quit gesture are no longer used on this page.

With hubDeckIcon set in the apps file, the converter replaces the last Stream Deck shortcut with the installed HubDeck app. A double press hides the window in the tray so the deck keeps working. The iRacing Screenshot Tool key uses the camera logo from its installed resources when available.

The converter replaces the standard Firefox shortcut with Zen Browser when it finds `zen.exe` in the local apps list or the default Program Files folder. It uses Zen’s installed logo and keeps Firefox when Zen is unavailable.

While Programs is visible, the patched host checks running executable names every 1.5 seconds. A green dot marks an app with a matching process, including minimized or tray apps. A background process can keep the dot on after its window closes. The local `racing-programs.json` maps launch targets to process names, so a shortcut can have a different name from the program it starts. Restart HubDeck after editing this file. Missing mappings leave the buttons usable without dots.

Tap a Programs key to open it. Press it twice within 300 ms to request a normal close of that program’s main window. HubDeck waits briefly for the second press before launching. A long press never closes an app. The close helper leaves save prompts and background processes alone. Apps configured to minimize to the tray can keep their green dot.

Plexamp alone has a force-exit fallback. After two seconds, if the same local Plexamp processes are still running without a visible main window, the helper terminates them. This stops playback and can interrupt a sync.

## Sim Kit and fader lighting

HubDeck normally drops plugin images when a page closes. On Racing Desk the host keeps Sim Kit control keys registered by page and key while the profile is active. This lets Sim Kit update their pictures in the background and avoids the generic TIRES image on each return. Only the visible page receives key presses. A fresh plugin startup still needs time to supply the first pictures.

With an isolated HubDeck automation instance running Racing Desk and page transitions disabled, run `./test-page-icons.ps1 -AutomationDir <virtual-data-directory>`. It checks for the cyan TIRES placeholder on rapid trips between Racing and Replay.

This layout was tested with Sim Kit 0.7.20 and the official 0.2.73.0 plugin. Update the OpenDeck plugin in Sim Kit before converting. If HubDeck already has Sim Kit, update that integration too. The converter checks for the native Windows runtime and Dial action. It preserves existing Dial settings and upgrades legacy brightness and FFB knobs. HubDeck handles the large screen directly, so the converter turns off the OpenDeck page readout for these bindings.

For a new plugin directory the converter stages the official OpenDeck files with the same manifest adjustment as Sim Kit’s HubDeck installer. It drops the Node.js declaration so HubDeck starts the Windows runtime directly. If the OpenDeck plugin is absent, the converter uses the installed HubDeck copy. Manage subsequent updates in Sim Kit’s HubDeck integration.

The host restores the fader module’s hardware brightness to 100% when it connects. Wave Link keeps Game, Chat, Music and Browser at full color intensity. The microphone rests at 40% when quiet or muted and lights fully at a meter level of 0.02 or higher. It holds for 400 ms between words. These settings only affect the LEDs.

## Rebuild

Page icons come from the official Sim Kit plugin’s `artwork.json`. The dial keeps HubDeck’s selector visible at rest, with the current page centered between its neighbors. Each child page takes its parent’s spot. An active song returns three seconds after navigation. The converter also saves full-color fallback images for older builds. Run `npm ci --prefix ../opendeck-wave-link` from this directory to install the SVG renderer before converting. The glyph mapping lives in `page-icons.cjs`. To refresh the artwork, quit HubDeck and copy only the newly staged `racing-canvases.json` into the backed-up HubDeck data directory, then restart HubDeck.

Use PowerShell 7, Git, Node 22 or newer, pnpm, stable Rust with the Windows MSVC toolchain, Visual Studio C++ build tools, and WebView2. The patch targets [HubDeck v1.1.2](https://github.com/Przemotar/hubdeck/tree/v1.1.2), revision 83063a7b51493620ae409053e7e478be15631df8. Upstream is dual-licensed MIT or Apache-2.0. Keep its notices and licenses with distributions. The setup repository stores the local patch and conversion code. Obtain the application and third-party plugins separately.

Run from this directory. Use a new private folder outside Git. The staging folder includes local app paths, plugin credentials, artwork and executables. Keep all generated files local.

```powershell
$private = Join-Path $env:LOCALAPPDATA ("RacingDesk-" + (Get-Date -Format yyyyMMdd-HHmmss))
New-Item -ItemType Directory $private
./build.ps1 -Source "$private/source"
$apps = @{ hubDeckIcon = "$private/source/app/src-tauri/icons/build/hubdeck-win-256.png" }
Get-Process ChatGPT,Elgato.WaveLink,zen -ErrorAction SilentlyContinue |
  Where-Object Path | ForEach-Object { $apps[(Split-Path $_.Path -Leaf)] = $_.Path }
$apps | ConvertTo-Json | Set-Content "$private/apps.json"
node migrate.cjs "$private/stage" "$private/apps.json"
```

The converter reads the installed Racing Desk and Wave Link layouts and builds a new profile. It keeps plugins and global settings that HubDeck already has. Use `--standalone` as the final argument for a full private staging copy, including plugins HubDeck already has. Check that copy with `node verify.cjs "$private/stage"`. The installer refuses to overwrite existing files. Use a fresh staging directory without that flag for an existing installation.

## First installation

Start HubDeck once and close OpenDeck. In Windows Startup Apps, leave HubDeck enabled and disable OpenDeck. Keep the original OpenDeck setup for rollback. With HubDeck running, back up the executable and data first.

```powershell
$backup = "$private/backup"
New-Item -ItemType Directory $backup
Copy-Item "$env:LOCALAPPDATA/HubDeck/hubdeck.exe" $backup
Copy-Item "$env:APPDATA/dev.hubdeck.app" "$backup/data" -Recurse
./install.ps1 -Stage "$private/stage" -Build "$private/source/target/release/hubdeck.exe" -Backup $backup
node verify.cjs
```

Installation pins Racing Desk and sets it as home. Unpin it to use automatic app switching. Keep Sim Kit, SimHub, Wave Link and any services used by the buttons running. Recheck sign-ins in HubDeck if a service stored its authorization outside OpenDeck’s plugin settings. Dictation to Linear uses the Elgato SDK legacy settings option. The official Sim Kit executable and plugin code stay unchanged.

## Updating an existing installation

A stock update replaces the patched host. With stock Next Page, the dial visits all ten pages and a press advances one page. Rebase the patch onto the new version and retest the dial and faders. Back up the current executable and profile, quit HubDeck, then replace the executable. Keep the live profile to preserve edits. When upgrading from the older Go to page or Scroll binding, copy only `controls.dial` from the newly staged Racing Desk profile while HubDeck is closed.

After restarting, turn through all six main pages in both directions. Press from Tools to return to Racing. From Cameras, one clockwise step should open Programs. Press the yellow knob to check the FFB readout and wait for the song or page selector to return.

To roll back, quit HubDeck, save the current data folder under another name, restore the backed-up executable and data folder, then select one deck application for startup.

## Checks

Run `node --test simkit.test.cjs` from this directory. After installation, check the light in both directions and press the FFB knob with the simulator disconnected. Expect “NO SIM” and then the previous page. Check the microphone LED while speaking and muted. If all five colors seem dim, check the fader module’s brightness in HubDeck diagnostics. Five hexadecimal `64` values mean 100% on all five channels.

Run `cargo test --locked -p hubdeck --lib --release --features tauri/custom-protocol` from the patched source. The local verifier checks the original layout counts, page links, plugin actions, app launch steps and knob settings. It does not operate external services. Check live audio, SimHub, recording, streaming and account integrations separately.

The local HubDeck executable also serves its official profile-editing MCP tools over stdio with `--mcp`. The migration does not change AI client configuration or enable remote control.
