# Familiar evolution (PRO and MAX)

Khen, 2026-12-15. Every familiar has three stages: **Base** (as before), **PRO evolution** (bigger numbers) and **MAX evolution** (PRO plus a bonus).

## Rules

- Unlocked forever in the Bestiary (tap a familiar). The familiar needs a full XP bar first, then COIN buys the stage: PRO 300 COIN, MAX 500 COIN. MAX needs PRO.
- XP: the familiar you hold when you WIN a run gets Easy 1, Normal 2, Hard 3, Nightmare 4, Corrupted 6 XP. One bar per familiar, total XP: 2 for PRO, 10 for MAX. Lost runs give none.
- In a run a familiar always joins as Base (the Familiar Den and the shop always offer Base). At each Year change it moves up ONE stage, but never past the highest stage unlocked. So a Year 1 familiar with MAX unlocked is PRO in Year 2 and MAX in Year 3; one bought in a Year 2 shop is PRO in Year 3. A new familiar replaces the old one and starts Base again.
- The map shows a "<name> evolved!" popup on the new Year. Battle shows a PRO/MAX pill at the familiar's feet; the run bar and Bestiary tiles show it too.
- Numbers live in data/config.json "familiar_evolution"; stage effects in data/familiars.json "pro" and "max".
- Art: familiar_<id>_pro.png and familiar_<id>_max.png (prompts: design/familiar-evolution-art-prompts.md). Until a stage's art is imported the game shows the Base painting (MAX falls back to PRO art if only that exists).
- Test a stage in a quick fight: ?enemy=grumpy_muffin&familiar=teacup_dragon&famstage=2

## All 36

| Familiar | Base | PRO | MAX (bonus) |
|---|---|---|---|
| Teacup Dragon | Apply 1 Burn each turn. | Apply 2 Burn each turn. | Apply 2 Burn each turn. Fight start: apply 3 Burn. (**Fight start: apply 3 Burn.**) |
| Mist Toad | Every 2nd turn: apply 1 Poison. | Every 2nd turn: apply 2 Poison. | Every 2nd turn: apply 2 Poison and 1 Weak. (**Also applies 1 Weak.**) |
| Ribbon Snake | Every 2nd turn: apply 1 Bleed. | Every 2nd turn: apply 2 Bleed. | Every 2nd turn: apply 2 Bleed and 1 Exposed. (**Also applies 1 Exposed.**) |
| Hex Newt | Every 3rd turn: apply 1 Cursed (the enemy loses 2 max HP). | Every 3rd turn: apply 2 Cursed (the enemy loses 2 max HP per stack). | Every 3rd turn: apply 2 Cursed. Fight start: apply 1 Cursed. (**Fight start: apply 1 Cursed.**) |
| Star Raven | Apply 1 Weak each turn. | Apply 2 Weak each turn. | Apply 2 Weak and 1 Frail each turn. (**Also applies 1 Frail.**) |
| Ember Fox Kit | Apply 1 Exposed each turn. | Apply 2 Exposed each turn. | Apply 2 Exposed and 1 Burn each turn. (**Also applies 1 Burn.**) |
| Frost Ferret | Apply 2 Frail each turn. | Apply 3 Frail each turn. | Apply 3 Frail and 1 Weak each turn. (**Also applies 1 Weak.**) |
| Thunder Hare | Every 4th turn: Stun the enemy (it skips its next move). | Every 3rd turn: Stun the enemy (it skips its next move). | Every 3rd turn: Stun the enemy. Fight start: apply 2 Paralyze. (**Fight start: apply 2 Paralyze.**) |
| Static Eel | Every 2nd turn: apply 1 Paralyze. | Every 2nd turn: apply 2 Paralyze. | Every 2nd turn: apply 2 Paralyze and deal 3 damage. (**Also deals 3 damage.**) |
| Pebble Golem | Gain 1 Block each turn. | Gain 3 Block each turn. | Gain 3 Block each turn. Fight start: gain 5 Armor. (**Fight start: gain 5 Armor.**) |
| Prickle Hedgehog | Gain 1 Armor each turn. Armor stays, so it builds up. | Gain 2 Armor each turn. Armor stays, so it builds up. | Gain 2 Armor and 2 Mirror each turn (Mirror hits back once if you are hit). (**Also gains 2 Mirror.**) |
| Lantern Moth | Heal 1 each turn. | Heal 2 each turn. | Heal 2 each turn. Fight start: gain 3 Mend. (**Fight start: gain 3 Mend.**) |
| Glowcap Sprite | Every 2nd turn: gain 2 Mend (heal 2, then 1). | Every 2nd turn: gain 3 Mend (heal 3, then 2, then 1). | Every 2nd turn: gain 3 Mend and 3 Block. (**Also gains 3 Block.**) |
| Shell Turtle | Every 2nd turn: Keep Block (your Block stays into your next turn). | Each turn: Keep Block (your Block stays into your next turn). | Each turn: Keep Block and gain 2 Block. (**Also gains 2 Block each turn.**) |
| Mirror Magpie | Gain 2 Mirror each turn (hit back for 2 once if you are hit). | Gain 4 Mirror each turn (hit back for 4 once if you are hit). | Gain 4 Mirror and 2 Block each turn. (**Also gains 2 Block.**) |
| Mist Kitten | Every 4th turn: Phantom Step (the enemy's next attack misses). | Every 3rd turn: Phantom Step (the enemy's next attack misses). | Every 3rd turn: Phantom Step. Fight start: Phantom Step too. (**Fight start: Phantom Step.**) |
| Phoenix Chick | Once per fight: the first time you would drop to 0 HP, heal to 3 instead. | Once per fight: the first time you would drop to 0 HP, heal to 8 instead. | Once per fight: the first time you would drop to 0 HP, heal to 8 instead. Fight start: apply 2 Burn. (**Fight start: apply 2 Burn.**) |
| Dust Bunny | Each turn: remove 1 stack of a debuff from you (Stun and Web first). | Each turn: remove 2 stacks of debuffs from you (Stun and Web first). | Each turn: remove 2 stacks of debuffs from you and heal 1. (**Also heals 1 each turn.**) |
| Griffin Chick | Gain 1 Fury each turn (+1.5 damage on your attacks this turn). | Gain 2 Fury each turn (+1.5 damage per stack on your attacks this turn). | Gain 2 Fury each turn. Fight start: gain 1 Power. (**Fight start: gain 1 Power.**) |
| Lion Cub | Every 3rd turn: gain 1 Power (lasts the fight). | Every 2nd turn: gain 1 Power (lasts the fight). | Every 2nd turn: gain 1 Power. Fight start: gain 1 Power. (**Fight start: gain 1 Power.**) |
| Shield Beetle | Every 3rd turn: gain 1 Focus (lasts the fight). | Every 2nd turn: gain 1 Focus (lasts the fight). | Every 2nd turn: gain 1 Focus. Fight start: gain 1 Focus. (**Fight start: gain 1 Focus.**) |
| Rage Imp | Every 4th turn: Wrath (your attacks deal double damage this turn). | Every 3rd turn: Wrath (your attacks deal double damage this turn). | Every 3rd turn: Wrath and gain 2 Fury. (**Also gains 2 Fury.**) |
| Hummingbird | Your first card each turn: +1 damage if it attacks, else gain 1 Block. | Your first card each turn: +2 damage if it attacks, else gain 2 Block. | Your first card each turn: +2 damage if it attacks, else gain 2 Block. Also gain 1 Block each turn. (**Also gains 1 Block each turn.**) |
| Badger Pup | Gain 1 Bond each turn (the Hearth Spirit stays with you). | Gain 2 Bond each turn (the Hearth Spirit stays with you). | Gain 2 Bond each turn. Fight start: gain 3 Bond. (**Fight start: gain 3 Bond.**) |
| Grove Fawn | While the Hearth Spirit is with you, it always has Hearthfire and Ancient Grove. | While the Hearth Spirit is with you, it always has Hearthfire and Ancient Grove. Every 2nd turn: gain 1 Bond. | The Hearth Spirit always has Hearthfire and Ancient Grove. Every 2nd turn: gain 1 Bond. Fight start: gain 2 Bond. (**Fight start: gain 2 Bond.**) |
| Ink Owlet | Foresight 2 each turn. | Foresight 3 each turn. | Foresight 3 each turn. Fight start: gain 1 Focus. (**Fight start: gain 1 Focus.**) |
| Dream Sloth | Every 2nd turn: draw 1 extra card next turn. | Every 2nd turn: draw 2 extra cards next turn. | Every 2nd turn: draw 2 extra cards next turn and gain 3 Block. (**Also gains 3 Block.**) |
| Mana Wisp | Every 3rd turn: gain 1 extra mana next turn. Overflow counts 1 more mana. | Every 2nd turn: gain 1 extra mana next turn. Overflow counts 1 more mana. | Every 2nd turn: gain 1 extra mana next turn. Overflow counts 2 more mana. (**Overflow counts 2 more mana.**) |
| Echo Bat | Every 4th turn: your next spell this turn plays twice. | Every 3rd turn: your next spell this turn plays twice. | Every 3rd turn: your next spell plays twice. Fight start: your first spell plays twice too. (**Fight start: first spell plays twice.**) |
| Moon Tortoise | Each turn: gain 1 Block for each card you kept in hand from last turn (max 3). | Each turn: gain 2 Block for each card you kept in hand from last turn (max 3 cards). | Each turn: gain 2 Block per card kept in hand (max 3 cards) and 1 Armor. (**Also gains 1 Armor each turn.**) |
| Bounce Frog | Every 3rd turn: the next spell you play this turn comes back to your hand. | Every 2nd turn: the next spell you play this turn comes back to your hand. | Every 2nd turn: your next spell comes back to your hand, and draw 1 extra card next turn. (**Also draws 1 extra card next turn.**) |
| Shadow Cat | Once per turn, when one of your cards Vanishes, deal 2 damage. | Once per turn, when one of your cards Vanishes, deal 4 damage. | Every time one of your cards Vanishes, deal 4 damage. (**No longer once per turn.**) |
| Firefly Swarm | Each turn: add a Firefly to your hand (0 mana, deal 1 damage, gone after this turn). | Each turn: add 2 Fireflies to your hand (0 mana, deal 1 damage, gone after this turn). | Each turn: add 2 Fireflies to your hand and apply 1 Burn. (**Also applies 1 Burn each turn.**) |
| Crumb Mouse | Each turn: Vanish 1 Jinx from your hand and gain 2 Block. | Each turn: Vanish 1 Jinx from your hand and gain 4 Block. | Each turn: Vanish 1 Jinx from your hand and gain 4 Block. Also heal 1 each turn. (**Also heals 1 each turn.**) |
| Blood Bat | Your first Ritual spell each turn costs 1 less HP. | Your first Ritual spell each turn costs 2 less HP. | Your first Ritual spell each turn costs 2 less HP. Heal 1 each turn. (**Heals 1 each turn.**) |
| Scrappy Mongoose | Each turn you are at or below half HP: gain 3 Block. | Each turn you are at or below half HP: gain 5 Block. | Each turn you are at or below half HP: gain 5 Block and 1 Fury. (**Also gains 1 Fury when low.**) |
