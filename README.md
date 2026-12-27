# Peak Magic

A wizard-school roguelike deckbuilder for phones (portrait, touch first).
Built as a web app with **TypeScript + Vite**, rendered with **PixiJS** and animated with **GSAP**,
so it can be wrapped into an Android app with **Capacitor** later.

Current state: a **full Act 1 run**. Title screen, a branching Act 1 map (fights, 2 elites, events, shop,
rest site) ending in the Bobby boss, with gold, card rewards, relics from elites, card upgrades and removal.
The run saves after every step, so you can close the page and Continue later.

## Play it

- **Online:** https://peakbali.github.io/Peak-Magic/ (rebuilt on every push to `main`).
- **On your computer:** install [Node.js 22](https://nodejs.org), then in the repo folder:

```
npm install
npm run dev
```

Open the address it prints (it also prints a network address you can open on your phone on the same Wi-Fi).

Handy URL options: `?seed=7` makes a new run's map, deck and shuffles repeatable. `?continue` skips the title screen into a saved run.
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

## On your phone

- **Install app (any phone):** the web build is an installable app (PWA). The title screen's *Install app* button
  adds it to the home screen; it then opens full screen and works offline (`public/manifest.webmanifest`, `public/sw.js`).
- **Android APK:** `android/` is the Capacitor project (package `com.peakbali.peakmagic`). The *Android APK*
  workflow builds it on every push; on `main` it publishes `peak-magic.apk` to the
  [android-latest release](https://github.com/peakbali/Peak-Magic/releases/tag/android-latest), which the title
  screen's *Android APK* button downloads. Test builds are signed with the checked-in debug key
  (`android/app/debug.keystore`) so new versions install over old ones; the Play Store build will need its own secret key.
- Build it yourself (Node 24 + Android Studio): `npm run build && npx cap sync android`, then open `android/` in Android Studio.
- App icon: Khen's fire wizard painting `tools/art/src/app_icon_fire_wizard.png`; `python3 tools/art/import_app_icon.py` makes the web icons and Android launcher icons. `node tools/art/rasterize_icons.mjs` makes the launch splash.

## Run screens and missing paintings

`src/game/run.ts` holds the run rules (map generation, rewards, shop, rest, events). `src/ui/run/` draws the screens.
Backgrounds `bg_title`, `bg_shop`, `bg_rest` and `bg_event` are used automatically once their paintings are added
with `tools/art/prepare_backgrounds.py`; until then the title uses the Act 1 map and the others the Act 1 hall.

## Tests

```
npm test
```
