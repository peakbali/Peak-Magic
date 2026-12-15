# Peak Magic: home screen (title menu) art prompts

The home screen was redesigned on 15 Dec 2026 in the style of a mobile game lobby: top bar with the gear and COIN,
the Cup and Portal either side of the logo, Help / Install / APK in the top bar beside the gear, a big Play button low down and a bottom nav bar
(Store, Library, Home, Bestiary, History). Everything works now with **code-drawn placeholders**. These pieces would
make it look finished. Same rules as `ui-art-prompts.md` (attach a finished UI piece as the style reference, magenta
#FF00FF or transparent background, no text).

**Upload to:** project folder `UI ART/` with the exact filename, then ask for an import (they go to `src/art/ui/<name>.webp`).

## Priority

| # | Piece | Save as | Final size | Today (placeholder) | Hooked up? |
|---|---|---|---|---|---|
| 1 | Nav icon: Store | `nav_store.png` | 256 x 256 | HUD coin | yes, swaps in on import |
| 2 | Nav icon: Library | `nav_library.png` | 256 x 256 | HUD book | yes |
| 3 | Nav icon: Home | `nav_home.png` | 256 x 256 | drawn star | yes |
| 4 | Nav icon: Bestiary | `nav_bestiary.png` | 256 x 256 | drawn claw marks | yes |
| 5 | Nav icon: History | `nav_history.png` | 256 x 256 | HUD map scroll | yes |
| 6 | Side icon: Help | `side_help.png` | 256 x 256 | gold "?" text | yes |
| 7 | Side icon: Install | `side_install.png` | 256 x 256 | drawn arrow + tray | yes |
| 8 | Side icon: APK | `side_apk.png` | 256 x 256 | drawn phone | yes |
| 9 | Side icon: House Cup | `side_cup.png` | 256 x 256 | drawn trophy | yes |
| 10 | Nav tab slot: selected | `nav_tab_on.png` | 384 x 384 | drawn lit plate | needs a small wiring step |
| 11 | Nav tab slot: not selected | `nav_tab_off.png` | 384 x 384 | drawn dark plate | needs a small wiring step |
| 12 | Nav bar strip | `nav_bar.png` | 1536 x 256 | drawn dark wood gradient | needs a small wiring step |
| 13 | Play button plate | `btn_play.png` | 1536 x 512 | the gold button | needs a small wiring step |

Icons sit on a round frame (`btn_round`, 54 px for the Cup, 38 px for Help / Install / APK in the top bar) or a 72 px nav slot, so they must read at about 25-36 px: one bold
object, thick outline, no fine detail.

## STYLE (paste after every subject)

> Painted dark fantasy mobile card game UI art, like a premium card roguelike: modern comic inking with bold black
> outlines, carved dark iron and aged bronze with antique gold trim, small rivets and engraved rune details,
> hand-painted wear, scratches and crisp edge highlights, painted cel shading, warm light from the upper left, subtle
> grungy texture. Rich but slightly muted colors. Clean, readable shapes that still work when small. Transparent
> background (PNG); if transparency is not possible, use a plain flat magenta #FF00FF background. No text anywhere:
> no letters, numbers, words, labels, logos, signature or watermark.

## Icon prompts (1-9)

Start each with: *"Create a single game UI icon, centered, seen straight on, filling about 85% of a square 1:1 canvas,
with a thick dark outline around the whole silhouette so it reads at 36 pixels. No frame, no circle, no background
shape behind it."* Then the subject, then STYLE.

**1. `nav_store.png`**: a small wooden market stall with a striped red and gold awning and a little pile of gold coins on the counter.

**2. `nav_library.png`**: a thick open spellbook with glowing blue runes on its pages and a ribbon bookmark.

**3. `nav_home.png`**: a wizard's tower with a pointed blue roof and one warm lit window, a tiny gold star above the roof.

**4. `nav_bestiary.png`**: a monster's clawed paw print with three glowing scratch marks beside it, dark purple and bone white.

**5. `nav_history.png`**: a rolled parchment scroll tied with a red wax seal, a small brass hourglass leaning on it.

**6. `side_help.png`**: a bold antique gold question mark with an engraved rune on its dot, slight glow.

**7. `side_install.png`**: a bold gold arrow pointing down into an open bronze chest.

**8. `side_apk.png`**: a small dark slate tablet framed in bronze (like a magic phone) with a gold down arrow glowing on its face.

**9. `side_cup.png`**: a gold trophy cup with two handles and a small house-crest shield on its front, no letters on the crest.

## Frames (10-13)

**10. `nav_tab_on.png`**: *"Create a game UI asset: a square bottom-navigation tab plate, the SELECTED state: warm
polished bronze frame with antique gold trim and a soft golden glow inside, plain flat dark amber centre (the game
draws an icon and a word on it). Square 1:1."* + STYLE. Make 11 as an edit of 10.

**11. `nav_tab_off.png`**: *"Same image, but the NOT selected state: darker worn bronze, no glow, plain flat dark
brown centre."*

**12. `nav_bar.png`**: *"Create a seamless horizontal tiling strip for the bottom of a mobile game screen: dark carved
wood planks with a thin antique gold rail along the top edge, plain and even along its whole length so it repeats
left to right. Wide 6:1."* + STYLE.

**13. `btn_play.png`**: *"Create a game UI asset: one big wide PLAY button plate, a thick glowing orange-gold face
inside a carved bronze frame with ornate end caps, like the main Play button of a mobile game lobby. All decoration
in the two end caps; the long top and bottom edges plain; the centre a flat, even orange-gold surface for the word
PLAY that the game writes on it. Wide 3:1."* + STYLE. Attach `btn_gold.png` (the current gold button) as the shape
reference.
