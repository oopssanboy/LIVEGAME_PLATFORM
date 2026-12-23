# Third-party game models

The Team Battle OBS client uses transparent renders of five downloadable 3D models from Mint. The WebP cut-outs are rendered from the corresponding GLB models and are used as Canvas sprites.

| Game element | Model | Source | License |
|---|---|---|---|
| Basic unit | Low Poly Medieval Guard | https://mint.gg/free-3d-models/low-poly-medieval-guard | CC0 1.0 Universal |
| Archer unit | Low Poly Archer | https://mint.gg/free-3d-models/low-poly-archer | CC0 1.0 Universal |
| Tank unit | Low Poly Orc | https://mint.gg/free-3d-models/low-poly-orc | CC0 1.0 Universal |
| Mage unit | Low Poly Wizard | https://mint.gg/free-3d-models/low-poly-wizard | CC0 1.0 Universal |
| Knight unit | Low Poly Medieval Guard render with in-game shield/sword class overlay | https://mint.gg/free-3d-models/low-poly-medieval-guard | CC0 1.0 Universal |
| Team base | Medieval Castle Fortress | https://mint.gg/free-3d-models/medieval-castle-fortress | CC0 1.0 Universal (model by Quaternius) |

The model pages state that the models and transparent 1200 × 1200 cut-outs are released under CC0 1.0 Universal and may be used, modified and redistributed for personal or commercial projects without attribution. Attribution is included here as provenance.

## Runtime behavior

- The game loads the model cut-outs from `mint.gg` when an OBS Browser Source opens. The Wizard gift cut-out is a separate transparent PNG from the Low Poly Wizard page.
- Blue castle art receives a blue hue treatment; red castle art retains its red roof and flags. Team identity is reinforced by HUD colors, base rings and unit pennants.
- The game rules, game state, rendering loop and fallback renderer remain local. Mage uses the Low Poly Wizard transparent PNG published by Mint; Knight reuses the CC0 guard cut-out with a local shield/sword overlay to distinguish its role.
- If a model image cannot be loaded, the client falls back to built-in Canvas drawing. Gameplay does not depend on the external image host.
- These are static rendered views of 3D models, not animated 3D meshes. The game still renders through the existing 2D Canvas pipeline.
