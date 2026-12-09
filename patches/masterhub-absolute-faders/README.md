# Absolute MasterHUB fader positions

The Wave Link plugin uses physical slider positions instead of relative encoder ticks. A small patch to the MasterHUB driver publishes its existing fader-position cache through the local MQTT connection used for lighting. Positions are integers from 0 to 100 on `<prefix>/<device>/<index>/position`. They are not retained. Reconnecting publishes the current positions again.

Upstream: https://github.com/KamilKobylarek/opendeck-masterhub

Source revision: `f8914f8e8c3dda5db21e4ae9dc7bcba54a4f3f18`, version 0.2.0, GPL-3.0-or-later. The patch changes only `src/mqtt.rs`. The driver continues to own the USB connection; no second hardware reader is started.

Run `powershell -File scripts/build-masterhub-driver.ps1` from the repository root. Git, Rust/rustup and the MSVC build tools are required. The script downloads the pinned upstream source, applies the included patch, and builds the Windows driver. Build output stays in the ignored `build` directory. `scripts/install-local-plugins.cjs` installs that binary before enabling absolute faders.

The native MQTT tests passed with `cargo test --locked mqtt::tests --quiet`: four passed and two ignored. JavaScript tests cover direct position mapping, fast sweeps, independent sliders, exact zero at the lower stop, and position messages through the real local MQTT broker.

The Wave Link plugin coalesces intermediate positions while an update is in flight and always sends the latest position. Other rotary controls retain their relative behavior. Channel IDs, mix assignments and the microphone's all-mixes assignment remain in the saved profiles.

To restore the original behavior, disable `absoluteFaders` in the Wave Link plugin's local `masterhub-lighting.json`, then restore the previous native driver. Restart OpenDeck after changing both files.
