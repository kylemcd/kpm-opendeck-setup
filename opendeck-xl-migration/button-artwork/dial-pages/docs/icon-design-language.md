# MasterHUB dial page artwork

Design version 0.1.0. Editable SVG replacements for the existing dial page graphics. Sources live beside the OpenDeck migration in button-artwork/dial-pages. Awaiting Kyle's physical-screen sharpness feedback.

Kyle requested the original colored page icon and an inset white circular outline, with no text, page dots or navigation arrows. He then reported blurry page symbols. The old implementation enlarges 144-pixel raster tiles to 288 pixels and crops to 240, producing a four-pixel soft transition at the Racing monitor's edge. Preserve the visible metaphors and palette while replacing that scaling step with native vector rendering.

Use a 240 by 240 canvas for the 240-pixel round dial, with a full-bleed colored circle and white outline centered at radius 113 with a 4.5-pixel stroke. This frame is an intentional weight exception to the nine-pixel rounded foreground strokes. Rounded joins/caps, simple editable paths, circles and rectangles match the existing page symbols. Draw a blue monitor and steering wheel for Racing, purple headphones for Audio, a gold video camera for Replay, a coral broadcast antenna for Streaming, a green application window for Programs, and a magenta wrench for Tools. Color endpoints are sampled from the original imported tiles. Keep the foreground away from the circular frame, and do not embed a raster thumbnail in an SVG.

The outer background intentionally reaches the circular screen edge. Foreground symbols and the inset frame must remain fully visible. The principal supported display size is 240 pixels; 120 pixels is a secondary review size. Smaller workbench recognition sheets are diagnostic only. No 16-pixel toolbar use is intended. Gradients and the two fixed white stroke weights are part of this full-color tile family, not theme-dependent monochrome interface icons.

Original page PNGs in dial-sharpness/ are visual references. New geometry is an agent implementation of Kyle's correction, not recorded user approval of the replacements. Review evidence lives under review/. The root dial-page-artwork.cjs is the single source for both these SVGs and future page generation.
