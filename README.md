# Peak Magic

A wizard-themed roguelike deckbuilder made with **Godot 4** (GDScript).

This is the project foundation: a main menu, a smooth fade between scenes, and a
small card demo (draw, fanned hand, hover, play). The cards in the demo are
placeholders to show off the animations. Real rules, houses and races come from
the design document once it is finished.

---

## 1. Get the project on your computer (GitHub Desktop)

1. Open **GitHub Desktop**.
2. **File → Clone repository…**, pick the **GitHub.com** tab, choose
   `peakbali/Peak-Magic`, choose where to save it, and press **Clone**.
3. To try a branch that isn't merged yet (for example a pull request), use the
   **Current branch** dropdown at the top and pick that branch. The files on
   disk switch instantly.

## 2. Open it in Godot

You need **Godot 4.3 or newer**, the standard version (not the ".NET" one).

1. Open Godot. You'll see the **Project Manager**.
2. Click **Import** and browse to the folder you cloned in step 1.
3. Select the `project.godot` file, then **Import & Edit** (on newer versions
   it may just say **Open**).
4. The first time, Godot spends a few seconds importing. That creates a hidden
   `.godot/` folder, which is a cache and is ignored by git.
5. Press **F5** (or the ▶ Play button, top right) to run the game.
   **F6** runs only the scene you have open, which is handy for testing one screen.

If Godot says the project was made with an older version and asks to upgrade,
that's fine: say yes.

## 3. What to try

- The main menu fades in and the title gently glows. Hover the buttons to see them pop.
- **Card Demo** fades to the demo screen, which deals 5 cards.
- Hover a card: it lifts, grows, straightens, and its neighbours slide aside.
- Click a card: it flies to the play area, flashes and fades out.
- Click the **Deck** to draw one card, or **Draw 5** to deal several.
  The hand fans out and squeezes together as it fills (max 10).
- **< Menu** fades back to the main menu.

---

## Folder layout

```
project.godot          Godot's project settings (window size, main scene, autoloads)
icon.svg               App icon
autoload/              Scripts that are always loaded, available everywhere
  scene_transition.gd  Fade-out / fade-in when switching screens
scenes/
  main_menu/           Main menu scene + script
  card_demo/           The card demo screen
  cards/               Reusable card scene (card.tscn) and hand layout (hand.gd)
theme/main_theme.tres  Shared look for buttons, panels and text
assets/                Art, audio and fonts go here later
data/                  Game content (cards, houses, races…) once the design is set
```

Each scene (`.tscn`) sits next to the script (`.gd`) that drives it.

## Godot in web-dev terms

If you've built games in HTML/TypeScript/Preact, these map roughly like this:

| Godot | Web equivalent |
| --- | --- |
| **Scene** (`.tscn`) | A component. Can be reused inside other scenes, like `card.tscn` inside the demo. |
| **Node** | A DOM element. `Control` nodes are UI, like divs with layout. |
| **Script** (`.gd`) | The component's logic, attached to one node. |
| **Signal** | An event (`onClick`, custom events). `button.pressed.connect(fn)` ≈ `addEventListener`. |
| **Tween** | A CSS transition you start from code: "animate this property to that value over 0.3s". |
| **Autoload** | A global singleton / store, alive across all scenes. |
| **Theme** | A global stylesheet. |
| `_ready()` | `useEffect(() => …, [])` / on mount. |

## Where the animations live

- `autoload/scene_transition.gd`: the fade between screens. Call
  `SceneTransition.change_scene("res://path/to/scene.tscn")` from anywhere.
- `scenes/cards/hand.gd`: works out where each card sits in the fan (spacing,
  arc, tilt, hover spread) and tells each card to slide there.
- `scenes/cards/card.gd`: hover lift, slide into place, and the play animation.
- `scenes/main_menu/main_menu.gd`: menu intro, title glow, button hover pop.

Most numbers (lift height, spacing, timings) are constants or `@export`
variables at the top of those files, so they're easy to tweak. `@export`
values also show up in Godot's **Inspector** panel when you select the node.

## Notes for git

- Commit the `.uid` files Godot 4.4+ creates next to scripts; they keep
  references stable.
- `.godot/`, exported builds and `export_presets.cfg` are ignored on purpose.
