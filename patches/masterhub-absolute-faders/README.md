# Absolute MasterHUB fader positions

The Wave Link plugin uses physical slider positions instead of relative encoder ticks. A small patch to the MasterHUB driver publishes its existing fader-position cache through the local MQTT connection used for lighting. Positions are integers from 0 to 100 on `<prefix>/<device>/<index>/position`. They are not retained. Reconnecting publishes the current positions again.

Upstream: https://github.com/KamilKobylarek/opendeck-masterhub

Source revision: `f8914f8e8c3dda5db21e4ae9dc7bcba54a4f3f18`, version 0.2.0, GPL-3.0-or-later. The absolute-position patch changes only `src/mqtt.rs`. The driver continues to own the USB connection; no second hardware reader is started.

Run `powershell -File scripts/build-masterhub-driver.ps1` from the repository root. Git, Rust/rustup and the MSVC build tools are required. The script downloads the pinned upstream source, applies all three patches, runs the socket regression tests, and builds the Windows driver. Build output stays in the ignored `build` directory. `scripts/install-local-plugins.cjs` installs that binary before enabling absolute faders.

## WebSocket recovery (December 22, 2026)

Apply `websocket-recovery.patch` after `windows-pending-io.patch`. An invalid WebSocket opcode (observed with opcode 4) could make the driver exit while OpenDeck kept running. The MasterHUB then displayed its firmware screens.

On an invalid opcode, the driver discards the damaged stream and retries registration up to three times on the original local port. This gives OpenDeck time to remove the old connection. After receiving a text event, the driver resends each connected module's layout, clears the old send failure and delivers the first event to the normal handler. USB workers stay open during recovery. A host Close frame or exhausted retries still lead to shutdown.

The build runs `cargo test --release --locked host_socket`. Alongside the four polling tests, one test injects opcode 4 and another uses a loopback server to reject the first reconnect, accept the next one and verify layout replay and shutdown flag clearing. No hardware is needed for these tests.

## Windows socket polling fix (December 14, 2026)

`windows-pending-io.patch` updates `src/main.rs` and adds `src/host_socket.rs`. The driver previously treated Windows socket error 997 (`WSA_IO_PENDING`) as fatal, shut down its USB workers, and returned the screens to firmware mode. OpenDeck could remain responsive while the MasterHUB showed its default screens. A recorded live failure and a regression test reproduced this shutdown path.

The patched read path waits 20 ms and polls again for that Windows pending result, preserving any partial WebSocket frame. Real connection failures and host Close frames still reach the existing shutdown path. This fixes the observed pending-I/O exit; it does not introduce a general restart supervisor or change how real disconnects are handled.

`cargo test --release --locked host_socket::tests` covers pending I/O between frame header bytes, ordinary idle read timeouts, a real connection reset, and a host Close frame. The pending-I/O test failed with the original read policy and passed after the fix.

The native MQTT tests passed with `cargo test --locked mqtt::tests --quiet`: four passed and two ignored. JavaScript tests cover direct position mapping, fast sweeps, independent sliders, exact zero at the lower stop, and position messages through the real local MQTT broker.

The Wave Link plugin coalesces intermediate positions while an update is in flight and always sends the latest position. Other rotary controls retain their relative behavior. Channel IDs, mix assignments and the microphone's all-mixes assignment remain in the saved profiles.

To restore the original behavior, disable `absoluteFaders` in the Wave Link plugin's local `masterhub-lighting.json`, then restore the previous native driver. Restart OpenDeck after changing both files.
