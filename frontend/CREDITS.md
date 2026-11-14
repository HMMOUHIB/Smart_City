# Credits

## Uiverse.io elements (MIT licence)

These open-source elements from [Uiverse.io](https://uiverse.io) (repository [uiverse-io/galaxy](https://github.com/uiverse-io/galaxy), MIT) were adapted to the app's colours, accessibility and motion rules. Since v4 they are re-coloured for the light "Porcelaine" theme; the primary/secondary buttons, icon buttons, search field and panels that used to come from Uiverse were replaced by the app's own styles. The CSS lives in `src/index.css` (section "Components adapted from Uiverse.io").

| Element in the app | Original | Author | What changed |
|---|---|---|---|
| Keyboard keys (`.keycap`) | [quick-husky-74](https://uiverse.io/Yaya12085/quick-husky-74) | Yaya12085 | Scaled down to an inline key, light keycap |
| Segmented choice (`.segmented`, severity) | [stale-parrot-18](https://uiverse.io/Saiyed-Tanvir/stale-parrot-18) | Saiyed-Tanvir | Real radio inputs, colour follows the chosen severity, tilt off with reduced motion |
| Radar (`Radar`, loaders, GPS search) | [great-swan-88](https://uiverse.io/Javierrocadev/great-swan-88) | Javierrocadev | Conic sweep, violet on white instead of green |
| Card stack (duplicate moment) | [black-dragon-31](https://uiverse.io/Spacious74/black-dragon-31) | Spacious74 | Two peeking cards drawn with pseudo-elements |
| Dual-ring spinner (button loading) | [curly-rabbit-4](https://uiverse.io/AHMED-MIT/curly-rabbit-4) | AHMED-MIT | Sized in `em`, accent inner ring |

## Map

- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, vector tiles [OpenMapTiles](https://openmaptiles.org) served by [OpenFreeMap](https://openfreemap.org) (no API key).
- Map style `src/components/map/porcelaine.json` (light, used since v4) is a recolour of `nuit-tunis.json` made by `scripts/recolor-map-style.py`; `nuit-tunis.json` itself is derived from the OpenFreeMap "dark" style ([hyperknot/openfreemap-styles](https://github.com/hyperknot/openfreemap-styles), MIT): recoloured, 3D buildings and glowing main roads added by `scripts/build-map-style.py`.
- Rendering: [MapLibre GL JS](https://maplibre.org) (BSD-3-Clause), heat map with [deck.gl](https://deck.gl) (MIT).

## Visual direction

v4 "Porcelaine": four light dashboard shots supplied by the project owner (glass cards around an isometric city, a light ops dashboard with ring gauges and a ranking table, two "live 3D view" smart-space dashboards with a left icon rail and pins) and a short motion reference of an isometric smart city. They set the direction only: layout ideas, light glass surfaces, the isometric city with pins. The isometric city (`src/components/city/IsoCity.jsx`) is drawn from scratch in SVG; no image or asset from the references is used.

v3 (previous direction): 
Moodboard from Pinterest searches "smart city map dashboard ui" (filter "Less AI"), "urban infrastructure icon set pictogram" and "map app ui floating panels dark": dark 3D city maps with blue buildings and glowing roads, HUD frames with corner brackets, signage pictograms. Nothing was copied from the pins; they set the direction only.

## Icons

`src/components/icons.jsx` is an original set drawn for this project (street objects on a 24 px grid, square caps, one lit part). Generic UI glyphs (chevrons, close, search) still come from [Lucide](https://lucide.dev) (ISC).
