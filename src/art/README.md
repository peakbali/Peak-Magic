# Drop-in art for the crafting loop

Save finished art here with the file name from the prompt files in the
project's `design/` folder, and the game uses it instead of the drawn
placeholder. No code change is needed: the files are picked up at build time.

| Folder | File names | Example |
|---|---|---|
| `runes/` | `rune_<rune>.png` | `rune_fire.png` |
| `materials/` | `mat_<material>.png` | `mat_ember_coal.png`, `mat_house_thread_ravencrest.png` |
| `spells/` | `spell_<spell>.png` (6:5 art, shown in the card's art window) | `spell_inferno.png` |

PNG, JPG and WebP all work. Keep files under about 300 KB each (resize to
512 px for runes and materials, 768 px wide for spells).

## Map icons

The map's ink-stamp icons are drawn in code (`src/ui/run/mapIcons.ts`). To use
real art instead, add `map/map_<kind>.png` where kind is `fight`, `elite`,
`event`, `gather`, `shop`, `rest` or `boss`. Gathering spots can each have their
own: `map/map_gather_<spot>.png` (tree, ore, pond, bookshelf). Square, with a
transparent background, about 128 px.

## Painted UI, wands, events, gathering spots

Made from the project uploads by scripts in `tools/art/` (each lists which
upload became which file, matched by eye against the prompt files in `design/`):

| Folder | Script | Notes |
|---|---|---|
| `ui/` | `import_ui_art.py` | Card frames, combat HUD, buttons, tabs, panels, bars, chips. Magenta keyed out. Fixed pieces replace the drawn SVG of the same name (`UI_RES` in `src/ui/assets.ts`); stretchy ones are 9-slices drawn by `src/ui/uiArt.ts`. |
| `wands/` | `import_wands.py` | `wand_<id>`; cut out of the 4 x 4 sheet and two single images. |
| `events/` | `import_scene_art.py` | `event_<id>`, shown across the top of the event panel. |
| `gathering/` | `import_scene_art.py` | `gather_<spot>_act<n>`, the object you tap. |
| `public/art/loading_sky.webp` | `import_loading_art.py` | The loading screen's castle, taken from Khen's video. Its stars are CSS in `index.html`. |
| `relics/` | `cutout_relics.py` | `relic_<id>`. |
| `potions/`, `events/`, `gathering/` (Years 2-3), backgrounds | `import_dec2_art.py` | The 13 potions, the 27 later events, the Year 2/3 gathering spots, and `bg_event` / `bg_gather_act1-3` in `public/art/backgrounds`. |
