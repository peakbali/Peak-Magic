# Peak Magic

A wizard-school roguelike deckbuilder for phones (portrait, touch first).
Built as a web app with **TypeScript + Vite**, rendered with **PixiJS** and animated with **GSAP**,
so it can be wrapped into an Android app with **Capacitor** later.

Current state: a **combat vertical slice**. Three Act 1 fights in a row (Grumpy Muffin, Sour Lemon Tart,
Jelly Wobbler) using the real rules and data from the design doc.

## Play it

- **Online:** https://peakbali.github.io/Peak-Magic/ (rebuilt on every push to `main`).
- **On your computer:** install [Node.js 22](https://nodejs.org), then in the repo folder:

```
npm install
npm run dev
```

Open the address it prints (it also prints a network address you can open on your phone on the same Wi-Fi).

Handy URL options: `?fight=1` starts at the Sour Lemon Tart, `?fight=2` at the Jelly Wobbler, `?seed=7` makes the deck and shuffles repeatable.
`?enemy=acro` fights any one of the 20 enemies (ids are the keys in `data/enemies.json`).
`?gallery` opens the enemy gallery: flip through all 20 and play each one's attack and hurt animations (`?gallery=rick` starts at one).

### Controls

- **Drag a card up** past the glowing line (or flick it upward) to cast it.
- **Tap a card** to see it big with its keyword explanations; tap it again to cast, tap outside to close.
- **Tap any icon** (intent, status, Block, mana, draw or discard pile, portrait) for its description.
- **Tap the enemy** or its name for its info sheet.
- **Hourglass** (bottom right) ends your turn.
- The player portrait is a placeholder: drop a square image over `public/art/portrait.svg` (the game crops it to a circle).

## Where things live

| Path | What |
|---|---|
| `data/*.json` | All game content: cards, enemies, statuses, keywords, rules (`config.json`), plus relics, wands, potions, familiars, events and quiz for later. |
| `src/game/` | Rules engine (`engine.ts`), pure logic with no drawing. Emits events that the UI animates. |
| `src/ui/` | The combat screen (`CombatScene.ts`), cards, enemy animations, HUD, effects. |
| `public/art/` | UI art as SVG files; enemy illustrations as WebP cut-outs in `public/art/enemies/`; painted backgrounds as WebP in `public/art/backgrounds/` (combat picks the boss arena, else the act's hall, else the old drawn hall `bg_act1.svg`). |
| `tools/art/` | `ui_art.py` draws the card frames, card art and icons; `combat_hud_art.py` draws the battle screen HUD (portrait and end turn rings, skull HP crest, wood dashboard, pile tiles, settings cog). `prepare_backgrounds.py` resizes the background paintings and darkens their card strip. `cutout_enemies.py` turns the raw AI enemy images into the game's cut-outs (background removal, trim, resize, WebP). |
| `tools/build_data.py` | Rebuilds the card/relic/etc. JSON from the design doc `.docx`. |
| `tests/` | Rules tests, run by CI (`npm test`). |

## Art

Every image is **original art drawn in code** (`tools/art/*.py` writes SVGs into `public/art/`).
The look follows the Dawncaster-style direction: dark fantasy panels, gold frames, inked characters.

To replace any piece with real illustrated art, save your file over the one in `public/art/` with the same
name. SVG works directly; for PNG/JPG, change the extension in `src/ui/assets.ts`. Re-running the
generator scripts overwrites `public/art/`, so stop using them for a file once it has real art.

## Android (later)

The build is Capacitor-ready: relative asset paths (`base: './'`), no server, fonts bundled offline,
safe-area aware. Adding Capacitor is roughly `npm i @capacitor/core @capacitor/cli @capacitor/android`,
`npx cap init`, `npx cap add android`, then `npm run build && npx cap sync`.

## Tests

```
npm test
```
