# Peak Magic: familiar art prompts (36), cut-outs

Redone 8 Dec 2026 for the battle screen. The familiar now stands on the left of the battle screen, under the potion belt and above the hand, with **no frame, box or circle**: just the creature, gently animated (each one has its own idle move: bob, sway, breathe, flutter, flicker...). The same cut-out is used in the Bestiary, the shop and the Familiar Den.

So each image is **one creature, full body, on a flat solid magenta background (#FF00FF)** that we key out later (same trick as the gathering cut-outs). Saved as `familiar_<id>.png`, square 1:1. Drop the finished files in the project folder **`FAMILIAR ART/`** and ask for an import. Until a painting exists the game draws a simple placeholder creature in the familiar's colour, with the same animation.

## How to use

1. Start with the Griffin Chick as the style anchor (or any spell art you already like).
   - Midjourney: add `--ar 1:1 --v 7 --style raw --s 200` and `--sref <anchor image URL>`.
   - ChatGPT / Gemini: upload the anchor image and add "Match its style exactly, but keep the flat magenta background."
2. For each familiar, paste the **subject** line + **STYLE**.
3. Check: one creature, whole body in frame (feet/tail/wings not cut off), standing or hovering at the bottom centre, clean dark outline all round, background pure flat magenta with no shadow, gradient, glow or scenery, no magenta inside the creature, no text.

## STYLE (paste after every subject)

> Dark fantasy mobile card game art, modern Marvel-style comic inking with painterly shading. Bold black outlines, cross-hatching, solid spot blacks, cel shading, high contrast, slightly muted rich colors, warm rim light from the upper left, expressive cartoon proportions, strong silhouette that reads at small size. Cozy and whimsical but dark, never gory. A single cute creature, full body from head to feet including tail and wings, nothing cropped, standing or hovering at the bottom centre of the image, three-quarter view turned toward the viewer's right, big expressive eyes. Isolated cut-out sticker style with a thick clean outline around the whole silhouette. Background: one flat solid pure magenta color (#FF00FF) filling the whole image edge to edge, no gradient, no vignette, no glow, no cast shadow, no ground, no scenery, no border, no circle. Do not use magenta or pink anywhere on the creature. Any magic effect stays small and touches the body. No UI, no text, no letters, no card frame, no icons.

## The 36 prompts

**1. Teacup Dragon** `familiar_teacup_dragon.png` (Apply 1 Burn each turn.)
> A palm-sized red dragon puffing smoke from a chipped teacup, with a small wisp of its magic close to its body.

**2. Mist Toad** `familiar_mist_toad.png` (Every 2nd turn: apply 1 Poison.)
> A fat green toad sitting in its own little cloud of fog, with a small wisp of its magic close to its body.

**3. Ribbon Snake** `familiar_ribbon_snake.png` (Every 2nd turn: apply 1 Bleed.)
> A little green snake with a silver bow, fangs out, with a small wisp of its magic close to its body.

**4. Hex Newt** `familiar_hex_newt.png` (Every 3rd turn: apply 1 Cursed (the enemy loses 2 max HP).)
> A purple newt with a glowing curse mark on its back, with a small wisp of its magic close to its body.

**5. Star Raven** `familiar_star_raven.png` (Apply 1 Weak each turn.)
> A dark blue raven with starry feathers, with a small wisp of its magic close to its body.

**6. Ember Fox Kit** `familiar_ember_fox_kit.png` (Apply 1 Exposed each turn.)
> An orange fox kit with a smouldering tail tip, with a small wisp of its magic close to its body.

**7. Frost Ferret** `familiar_frost_ferret.png` (Apply 2 Frail each turn.)
> A white ferret with frost on its whiskers, with a small wisp of its magic close to its body.

**8. Thunder Hare** `familiar_thunder_hare.png` (Every 4th turn: Stun the enemy (it skips its next move).)
> A grey hare with lightning-bolt ears, with a small wisp of its magic close to its body.

**9. Static Eel** `familiar_static_eel.png` (Every 2nd turn: apply 1 Paralyze.)
> A small blue eel crackling inside a glass jar, with a small wisp of its magic close to its body.

**10. Pebble Golem** `familiar_pebble_golem.png` (Gain 1 Block each turn.)
> A tiny rock golem wearing a moss hat, with a small wisp of its magic close to its body.

**11. Prickle Hedgehog** `familiar_prickle_hedgehog.png` (Gain 1 Armor each turn. Armor stays, so it builds up.)
> A hedgehog with shiny iron spines, with a small wisp of its magic close to its body.

**12. Lantern Moth** `familiar_lantern_moth.png` (Heal 1 each turn.)
> A moth whose round body glows like a lantern, with a small wisp of its magic close to its body.

**13. Glowcap Sprite** `familiar_glowcap_sprite.png` (Every 2nd turn: gain 2 Mend (heal 2, then 1).)
> A mushroom-cap sprite with glowing spots, with a small wisp of its magic close to its body.

**14. Shell Turtle** `familiar_shell_turtle.png` (Every 2nd turn: Keep Block (your Block stays into your next turn).)
> A turtle with a blue crystal shell, with a small wisp of its magic close to its body.

**15. Mirror Magpie** `familiar_mirror_magpie.png` (Gain 2 Mirror each turn (hit back for 2 once if you are hit).)
> A magpie clutching a tiny hand mirror, with a small wisp of its magic close to its body.

**16. Mist Kitten** `familiar_mist_kitten.png` (Every 4th turn: Phantom Step (the enemy's next attack misses).)
> A see-through kitten fading at the edges, with a small wisp of its magic close to its body.

**17. Phoenix Chick** `familiar_phoenix_chick.png` (Once per fight: the first time you would drop to 0 HP, heal to 3 instead.)
> A fluffy red chick with a little flame crest, with a small wisp of its magic close to its body.

**18. Dust Bunny** `familiar_dust_bunny.png` (Each turn: remove 1 stack of a debuff from you (Stun and Web first).)
> A fluffy grey bunny munching cobwebs, with a small wisp of its magic close to its body.

**19. Griffin Chick** `familiar_griffin_chick.png` (Gain 1 Fury each turn (+1.5 damage on your attacks this turn).)
> A fluffy gold chick with tiny wings, with a small wisp of its magic close to its body.

**20. Lion Cub** `familiar_lion_cub.png` (Every 3rd turn: gain 1 Power (lasts the fight).)
> A red-maned lion cub mid-roar, with a small wisp of its magic close to its body.

**21. Shield Beetle** `familiar_shield_beetle.png` (Every 3rd turn: gain 1 Focus (lasts the fight).)
> A beetle whose shell is a tiny round shield, with a small wisp of its magic close to its body.

**22. Rage Imp** `familiar_rage_imp.png` (Every 4th turn: Wrath (your attacks deal double damage this turn).)
> A small red imp stamping its feet, with a small wisp of its magic close to its body.

**23. Hummingbird** `familiar_hummingbird.png` (Your first card each turn: +1 damage if it attacks, else gain 1 Block.)
> An emerald hummingbird, wings a blur, with a small wisp of its magic close to its body.

**24. Badger Pup** `familiar_badger_pup.png` (Gain 1 Bond each turn (the Hearth Spirit stays with you).)
> A round yellow-black badger pup in a scarf, with a small wisp of its magic close to its body.

**25. Grove Fawn** `familiar_grove_fawn.png` (While the Hearth Spirit is with you, it always has Hearthfire and Ancient Grove.)
> A fawn with tiny glowing antlers, with a small wisp of its magic close to its body.

**26. Ink Owlet** `familiar_ink_owlet.png` (Foresight 2 each turn.)
> An owlet with ink-stained feathers holding a quill, with a small wisp of its magic close to its body.

**27. Dream Sloth** `familiar_dream_sloth.png` (Every 2nd turn: draw 1 extra card next turn.)
> A sleepy sloth hanging from a crescent moon, with a small wisp of its magic close to its body.

**28. Mana Wisp** `familiar_mana_wisp.png` (Every 3rd turn: gain 1 extra mana next turn. Overflow counts 1 more mana.)
> A floating blue flame with a happy face, with a small wisp of its magic close to its body.

**29. Echo Bat** `familiar_echo_bat.png` (Every 4th turn: your next spell this turn plays twice.)
> A bat with huge sound-wave ears, with a small wisp of its magic close to its body.

**30. Moon Tortoise** `familiar_moon_tortoise.png` (Each turn: gain 1 Block for each card you kept in hand from last turn (max 3).)
> A slow tortoise with a moon on its shell, with a small wisp of its magic close to its body.

**31. Bounce Frog** `familiar_bounce_frog.png` (Every 3rd turn: the next spell you play this turn comes back to your hand.)
> A springy frog caught mid-hop, with a small wisp of its magic close to its body.

**32. Shadow Cat** `familiar_shadow_cat.png` (Once per turn, when one of your cards Vanishes, deal 2 damage.)
> A black cat with glowing eyes, half in shadow, with a small wisp of its magic close to its body.

**33. Firefly Swarm** `familiar_firefly_swarm.png` (Each turn: add a Firefly to your hand (0 mana, deal 1 damage, gone after this turn).)
> A swirl of fireflies around a glass jar, with a small wisp of its magic close to its body.

**34. Crumb Mouse** `familiar_crumb_mouse.png` (Each turn: Vanish 1 Jinx from your hand and gain 2 Block.)
> A mouse nibbling a torn Detention Slip, with a small wisp of its magic close to its body.

**35. Blood Bat** `familiar_blood_bat.png` (Your first Ritual spell each turn costs 1 less HP.)
> A tiny red bat with a drop-shaped belly, with a small wisp of its magic close to its body.

**36. Scrappy Mongoose** `familiar_scrappy_mongoose.png` (Each turn you are at or below half HP: gain 3 Block.)
> A bandaged mongoose with its fists up, with a small wisp of its magic close to its body.
