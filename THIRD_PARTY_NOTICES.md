# Third-party notices

Original KPM plugin code, restore tools, and original vector artwork use the root MIT license.

## OpenDeck

`opendeck-xl-migration/OpenDeck` is a modified copy of [OpenDeck](https://github.com/nekename/OpenDeck), by Aman Khanna and its contributors. It remains GPL-3.0-or-later. Its full license is at `opendeck-xl-migration/OpenDeck/LICENSE.md`. Local changes and their date are recorded in `OpenDeck/LOCAL_CHANGES.md`. This repository supplies corresponding source for the included modifications. Preserve upstream notices when distributing it. The root MIT license does not replace the GPL.

## Ampdeck+

The patches under `patches/ampdeck` modify Ampdeck+ 2.0.23.0. Ampdeck+ is MIT licensed, copyright 2024 rackemrack and 2026 DreadHeadHippy. The full notice is in `LICENSES/AmpdeckPlus-MIT.txt`, copied from [the upstream license](https://github.com/DreadHeadHippy/AmpdeckPlus/blob/main/LICENSE). Keep that notice with patched distributions.

## Locally imported assets and plugins

Elgato Wave Link UI assets, application logos, copied button art, and private layout screenshots are excluded. Setup imports Wave Link assets from an installation you supply into an ignored local folder. Other plugin icons in layout templates refer to installed plugins. Importing these assets does not grant permission to redistribute them. Obtain other plugins from their authors, using the inventory in `docs/plugin-inventory.json` as a reference.

Node and Rust dependencies retain their respective licenses. Their source versions are recorded in the lockfiles; dependency directories and compiled distributions are excluded from this repository.
