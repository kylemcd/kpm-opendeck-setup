# Wave Link 3 for OpenDeck

Custom controls using Wave Link's local WebSocket API. Wave Link must be running. Controls include channel and mix volume/mute, output routing, input gain, paired horizontal and vertical faders, and encoder adjustments.

Live meters subscribe to channel and mix amplitudes without recording audio. MasterHUB LEDs follow the channel color and audio level. Audio changes appear temporarily on the screen dial. Music feedback can show track information and album art while playback continues.

The example layout assigns Game, Chat, Music, Browser, and Microphone to the five faders. Microphone changes apply across its configured mixes. Music transport uses the green knob. FFB and lighting are handled by the separate knob plugin. The screen dial remains a page selector with temporary feedback.

Install dependencies and import local Wave Link artwork using the root README. `node build-plugin.cjs` creates the manifest and generated icons/layouts. Imported Elgato assets remain in the ignored `elgato-assets` directory. `masterhub-lighting.example.json` is rendered with `.env.local` by the root configure tool; its actual device IDs are never committed.

Run `npm test` for control isolation, clamping, queued changes, routing, real plugin events, meters, MQTT delivery, music feedback, and readout behavior. Live hardware behavior still needs a physical check after changing assignments.
