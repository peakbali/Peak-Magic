# Familiar evolution (PRO and MAX)

Khen, 2026-12-15. Every familiar has three stages: **Base** (as before), **PRO evolution** (bigger numbers) and **MAX evolution** (the same effect one step bigger again).

Rescaled 2026-12-15 after Khen's review ("too powerful"): no extra bonus effects any more. Each stage raises the familiar's own number by one step, e.g. Teacup Dragon Burn 1 / 2 / 3. Familiars that act every few turns act one turn sooner per stage instead (every 4th, 3rd, 2nd).

## Rules

- Unlocked forever in the Bestiary (tap a familiar). The familiar needs a full XP bar first, then COIN buys the stage: PRO 300 COIN, MAX 500 COIN. MAX needs PRO.
- XP: the familiar you hold when you WIN a run gets Easy 1, Normal 2, Hard 3, Nightmare 4, Corrupted 6 XP. One bar per familiar, total XP: 2 for PRO, 10 for MAX. Lost runs give none.
- In a run a familiar always joins as Base (the Familiar Den and the shop always offer Base). At each Year change it moves up ONE stage, but never past the highest stage unlocked. So a Year 1 familiar with MAX unlocked is PRO in Year 2 and MAX in Year 3; one bought in a Year 2 shop is PRO in Year 3. A new familiar replaces the old one and starts Base again.
- The map shows a "<name> evolved!" popup on the new Year. Battle shows a PRO/MAX pill at the familiar's feet; the run bar and Bestiary tiles show it too.
- Numbers live in data/config.json "familiar_evolution"; stage effects in data/familiars.json "pro" and "max".
- Art: familiar_<id>_pro.png and familiar_<id>_max.png (prompts: design/familiar-evolution-art-prompts.md). Until a stage's art is imported the game shows the Base painting (MAX falls back to PRO art if only that exists).
- Test a stage in a quick fight: ?enemy=grumpy_muffin&familiar=teacup_dragon&famstage=2

## All 36

| Familiar | Base | PRO | MAX |
|---|---|---|---|
| Teacup Dragon | Apply 1 Burn each turn. | Apply 2 Burn each turn. | Apply 3 Burn each turn. |
| Mist Toad | Every 2nd turn: apply 1 Poison. | Every 2nd turn: apply 2 Poison. | Every 2nd turn: apply 3 Poison. |
| Ribbon Snake | Every 2nd turn: apply 1 Bleed. | Every 2nd turn: apply 2 Bleed. | Every 2nd turn: apply 3 Bleed. |
| Hex Newt | Every 3rd turn: apply 1 Cursed (the enemy loses 2 max HP). | Every 3rd turn: apply 2 Cursed (the enemy loses 2 max HP per stack). | Every 3rd turn: apply 3 Cursed (the enemy loses 2 max HP per stack). |
| Star Raven | Apply 1 Weak each turn. | Apply 2 Weak each turn. | Apply 3 Weak each turn. |
| Ember Fox Kit | Apply 1 Exposed each turn. | Apply 2 Exposed each turn. | Apply 3 Exposed each turn. |
| Frost Ferret | Apply 2 Frail each turn. | Apply 3 Frail each turn. | Apply 4 Frail each turn. |
| Thunder Hare | Every 4th turn: Stun the enemy (it skips its next move). | Every 3rd turn: Stun the enemy (it skips its next move). | Every 2nd turn: Stun the enemy (it skips its next move). |
| Static Eel | Every 2nd turn: apply 1 Paralyze. | Every 2nd turn: apply 2 Paralyze. | Every 2nd turn: apply 3 Paralyze. |
| Pebble Golem | Gain 1 Block each turn. | Gain 2 Block each turn. | Gain 3 Block each turn. |
| Prickle Hedgehog | Gain 1 Armor each turn. Armor stays, so it builds up. | Gain 2 Armor each turn. Armor stays, so it builds up. | Gain 3 Armor each turn. Armor stays, so it builds up. |
| Lantern Moth | Heal 1 each turn. | Heal 2 each turn. | Heal 3 each turn. |
| Glowcap Sprite | Every 2nd turn: gain 2 Mend (heal 2, then 1). | Every 2nd turn: gain 3 Mend (heal 3, then 1 less each turn). | Every 2nd turn: gain 4 Mend (heal 4, then 1 less each turn). |
| Shell Turtle | Every 2nd turn: Keep Block (your Block stays into your next turn). | Each turn: Keep Block (your Block stays into your next turn). | Each turn: Keep Block and gain 1 Block. |
| Mirror Magpie | Gain 2 Mirror each turn (hit back for 2 once if you are hit). | Gain 3 Mirror each turn (hit back for 3 once if you are hit). | Gain 4 Mirror each turn (hit back for 4 once if you are hit). |
| Mist Kitten | Every 4th turn: Phantom Step (the enemy's next attack misses). | Every 3rd turn: Phantom Step (the enemy's next attack misses). | Every 2nd turn: Phantom Step (the enemy's next attack misses). |
| Phoenix Chick | Once per fight: the first time you would drop to 0 HP, heal to 3 instead. | Once per fight: the first time you would drop to 0 HP, heal to 5 instead. | Once per fight: the first time you would drop to 0 HP, heal to 7 instead. |
| Dust Bunny | Each turn: remove 1 stack of a debuff from you (Stun and Web first). | Each turn: remove 2 stacks of debuffs from you (Stun and Web first). | Each turn: remove 3 stacks of debuffs from you (Stun and Web first). |
| Griffin Chick | Gain 1 Fury each turn (+1.5 damage on your attacks this turn). | Gain 2 Fury each turn (+1.5 damage per stack on your attacks this turn). | Gain 3 Fury each turn (+1.5 damage per stack on your attacks this turn). |
| Lion Cub | Every 3rd turn: gain 1 Power (lasts the fight). | Every 3rd turn: gain 2 Power (lasts the fight). | Every 3rd turn: gain 3 Power (lasts the fight). |
| Shield Beetle | Every 3rd turn: gain 1 Focus (lasts the fight). | Every 3rd turn: gain 2 Focus (lasts the fight). | Every 3rd turn: gain 3 Focus (lasts the fight). |
| Rage Imp | Every 4th turn: Wrath (your attacks deal double damage this turn). | Every 3rd turn: Wrath (your attacks deal double damage this turn). | Every 2nd turn: Wrath (your attacks deal double damage this turn). |
| Hummingbird | Your first card each turn: +1 damage if it attacks, else gain 1 Block. | Your first card each turn: +2 damage if it attacks, else gain 2 Block. | Your first card each turn: +3 damage if it attacks, else gain 3 Block. |
| Badger Pup | Gain 1 Bond each turn (the Hearth Spirit stays with you). | Gain 2 Bond each turn (the Hearth Spirit stays with you). | Gain 3 Bond each turn (the Hearth Spirit stays with you). |
| Grove Fawn | While the Hearth Spirit is with you, it always has Hearthfire and Ancient Grove. | While the Hearth Spirit is with you, it always has Hearthfire and Ancient Grove. Every 2nd turn: gain 1 Bond. | While the Hearth Spirit is with you, it always has Hearthfire and Ancient Grove. Gain 1 Bond each turn. |
| Ink Owlet | Foresight 2 each turn. | Foresight 3 each turn. | Foresight 4 each turn. |
| Dream Sloth | Every 2nd turn: draw 1 extra card next turn. | Every 2nd turn: draw 2 extra cards next turn. | Every 2nd turn: draw 3 extra cards next turn. |
| Mana Wisp | Every 3rd turn: gain 1 extra mana next turn. Overflow counts 1 more mana. | Every 2nd turn: gain 1 extra mana next turn. Overflow counts 1 more mana. | Each turn: gain 1 extra mana next turn. Overflow counts 1 more mana. |
| Echo Bat | Every 4th turn: your next spell this turn plays twice. | Every 3rd turn: your next spell this turn plays twice. | Every 2nd turn: your next spell this turn plays twice. |
| Moon Tortoise | Each turn: gain 1 Block for each card you kept in hand from last turn (max 3). | Each turn: gain 2 Block for each card you kept in hand from last turn (max 3 cards). | Each turn: gain 3 Block for each card you kept in hand from last turn (max 3 cards). |
| Bounce Frog | Every 3rd turn: the next spell you play this turn comes back to your hand. | Every 2nd turn: the next spell you play this turn comes back to your hand. | Each turn: the next spell you play this turn comes back to your hand. |
| Shadow Cat | Once per turn, when one of your cards Vanishes, deal 2 damage. | Once per turn, when one of your cards Vanishes, deal 3 damage. | Once per turn, when one of your cards Vanishes, deal 4 damage. |
| Firefly Swarm | Each turn: add a Firefly to your hand (0 mana, deal 1 damage, gone after this turn). | Each turn: add 2 Fireflies to your hand (0 mana, deal 1 damage, gone after this turn). | Each turn: add 3 Fireflies to your hand (0 mana, deal 1 damage, gone after this turn). |
| Crumb Mouse | Each turn: Vanish 1 Jinx from your hand and gain 2 Block. | Each turn: Vanish 1 Jinx from your hand and gain 3 Block. | Each turn: Vanish 1 Jinx from your hand and gain 4 Block. |
| Blood Bat | Your first Ritual spell each turn costs 1 less HP. | Your first Ritual spell each turn costs 2 less HP. | Your first Ritual spell each turn costs 3 less HP. |
| Scrappy Mongoose | Each turn you are at or below half HP: gain 3 Block. | Each turn you are at or below half HP: gain 4 Block. | Each turn you are at or below half HP: gain 5 Block. |
