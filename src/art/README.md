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
