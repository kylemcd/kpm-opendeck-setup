# OpenDeck window layout icons

Design version: 0.1.0. Agent-selected implementation of Kyle's December 6 request. Awaiting physical-device feedback.

These glyphs describe window destinations on Stream Deck XL and MasterHUB buttons. The collection lives beside the migration scripts in button-artwork/window-layouts. Final buttons are 144-pixel PNGs, displayed at approximately 72 to 96 pixels. Glyphs remain editable 24-unit SVGs and are reviewed at 48, 72 and 96 pixels. They are not intended for 16-pixel toolbar use.

Use a light monitor outline, rounded caps and joins, 1.5-unit strokes, and a blue filled destination. Monitor destinations use the same frame. Fill left quarter, center half or right quarter consistently. The upper-display icon shows vertically stacked screens, with the upper screen filled. The desk layout shows three window regions. Keep one unit of outer padding and at least one unit between separate regions. Solid fills and editable primitives are intentional. CurrentColor supplies the outline; var(--icon-accent) supplies destination fills.

Final device buttons have a dark background and inset rounded border, an uppercase target label above the monitor, and a destination label below. Labels are required: a monitor region alone cannot identify the target application. The three-region diagram requires the DESK LAYOUT label to distinguish it from one-window movement. Glyphs contain no bitmap artwork. The separate application-launch buttons use native installed application icons and readable names; those raster logos are not claimed as editable vector icons. The screenshot tool ships a generic Electron icon, so its button instead uses a blue camera pictogram with its full iRacing Screenshot label. Prefer shortcut-specific ICO assets when a launcher executable has a generic Windows icon, as with Garage 61.

Kyle reported that generic program and window-layout icons did not explain their actions. Generic launch grids and unlabeled window outlines are rejected for these controls. Existing positions, navigation, rotation, window targets and launch/quit behavior must remain intact.

No prior approved SVG references exist for this group. This family is a proposed implementation of the explicit correction, not recorded user approval. Review evidence is stored under review/. Future changes must preserve the shared frame and the left/center/right meaning unless Kyle requests a change.
