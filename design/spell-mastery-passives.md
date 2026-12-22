# Spell Mastery: permanent passive upgrades (design v1)

Status: **BUILT** (Khen said "go" 2026-12-15, same PR #146). v2: all 10 open questions answered by Khen (2026-12-15), see section 11. Khen's idea (2026-12-15), with his answers to the first proposal:

1. The passive fires once at the start of each of your turns, for every copy that is in your **hand**. Draw pile and discard don't roll.
2. **No cap** on procs per turn. The effect size grows with level, not only the chance.
3. COIN cost goes from about 100-200 at level 1 up to 1,000 at level 10. The level is permanent and belongs to the card.
4. A passive's own direct damage does **not** count toward the Portal's biggest hit (simple rule, section 8).
5. Each rune family gets its own themed passive.

## 1. Name: "Mastery"

The game already uses "Lv2-Lv4" for the run-gold **evolution** of a copy. To keep the two apart on screen, this doc calls the new permanent level **Mastery** (M1-M10, shown as pips or stars). Evolution changes what a card does when played this run. Mastery adds a passive that works in every run, forever.

| | Evolution (exists) | Mastery (new) |
|---|---|---|
| Paid with | run gold (50/75/100) | COIN |
| Lasts | this run only | forever |
| Belongs to | one copy in the deck | the card or spell itself (every copy, every run) |
| Levels | Lv1-4 | M0 (none) to M10 |
| Changes | the card's played effect | adds a passive while it sits in hand |

A spell's Mastery stays even though spells reset each run. If you have Inferno at M4 and craft Inferno again next run, every Inferno copy you hold is M4 from the first turn.

## 2. When it fires

- At the **start of your turn**, after mana is gained and the turn's draw is done, every card in your hand rolls once, left to right.
- Only cards in hand when the roll happens take part. A card drawn later in the turn (by Gale, Study, a Wisdom proc...) waits for next turn.
- Each copy rolls on its own. Two M5 Ward copies in hand roll twice.
- Retained cards (Retain, Barricade-style effects) roll again every turn they stay. This makes Retain a natural Mastery partner.
- A proc shows as a short pulse on the card plus a small floating icon (the status or Block icon) flying to its target. No ember or glow particles (Khen's 2026-12-01 rule).
- Passives only work in **battle**. Casting a spell as a skill in an event has no passive.
- A proc is **not a play**: it doesn't spend mana, doesn't count toward the 6 plays per turn, doesn't trigger "when you play" relics or Echo, and doesn't add evolution uses.

## 3. Chance and effect size

Chance is Khen's line: **5% per Mastery level**.

Effect size has 3 bands so the power curve has two clear "jumps" to aim for:

| Mastery | Chance | Effect band |
|---|---|---|
| M1 | 5% | A (base) |
| M2 | 10% | A |
| M3 | 15% | A |
| M4 | 20% | A |
| M5 | 25% | A |
| M6 | 30% | **B** |
| M7 | 35% | B |
| M8 | 40% | B |
| M9 | 45% | B |
| M10 | 50% | **C** |

M6 and M10 are the moments the card "levels up" in a way the player can feel, not just a few percent more.

## 4. Passive per rune family

Every two-rune spell and Grand Spell takes its passive from its runes. Values are per proc, for bands A / B / C.

| Rune | Passive (on proc) | A | B | C | Why |
|---|---|---|---|---|---|
| Fire | Apply Burn to the enemy | 1 | 2 | 3 | Heat |
| Water | Gain Block | 1 | 2 | 3 | Flow, defence |
| Earth | Gain Armor | 1 | 1 | 2 | Stone. Armor stays between turns, so it stays small |
| Air | Apply Exposed to the enemy | 1 | 1 | 2 | Wind opens guards |
| Light | Heal | 1 | 2 | 3 | Khen's example |
| Shadow | Apply Bleed to the enemy | 1 | 1 | 2 | Bleed is 2 damage per stack, so it stays small |
| Life | Apply Poison to the enemy | 1 | 1 | 2 | Poison never fades on its own, so it stays small |
| Mind | Apply Paralyze to the enemy | 1 | 1 | 2 | Paralyze already caps at 3 stacks, its own limit |
| Courage | Gain Fury (this turn) | 1 | 1 | 2 | Fury is +1.5 damage per attack, strong |
| Wisdom | Draw a card | 1 | 1 | 2 | Draw is strong, kept small |
| Loyalty | Gain Bond (Hearth Spirit) | 1 | 2 | 3 | Bond acts at half, rounded up |
| Ambition | Apply Cursed to the enemy | 1 | 1 | 2 | Cursed takes 2 max HP per stack |
| Time | Gain mana now | 1 | 1 | 2 | Mana is the strongest resource |
| Void | Strip enemy Armor (Block if no Armor) | 2 | 4 | 6 | Breaks Rick and Animated Armor slowly |

### Mixed spells (two different runes)

A spell like Black Flame (Fire + Shadow) rolls **once**. On a proc it picks one of its two runes at random and uses that rune's passive. So Black Flame at M6 has a 30% chance per turn, and each proc is either 2 Burn or 1 Bleed.

Same-rune spells (Inferno = Fire + Fire) always give their one passive. This gives the pure spells a predictable "signature" and the mixed ones variety.

### Grand Spells (three runes)

- They roll once, and a proc picks one of their three runes at random.
- **Resonance at M10:** a proc fires **all three** runes' passives at once (band C). This is the Grand Spell's reward for maxing it.
- They cost 1.5x the normal table (Grand Spells already cost 200-400 COIN to learn).

### House cards (4 defaults + 20 store cards)

House cards use their house rune:

| House | Rune | Passive |
|---|---|---|
| Griffindale | Courage | Fury |
| Ravencrest | Wisdom | Draw |
| Huffleball | Loyalty | Bond |
| Slytherwyn | Ambition | Cursed |

Store house cards are stronger than the defaults when played, but their passive is the same as the default's. That keeps the store card a choice about play, not a Mastery upgrade.

### Starters

| Card | Passive | A | B | C |
|---|---|---|---|---|
| Basic Attack | Deal damage to the enemy | 1 | 2 | 3 |
| Zap | Deal damage that ignores Block | 1 | 1 | 2 |
| Ward (2 copies) | Gain Block | 1 | 2 | 3 |

Starters are in every deck of every run, so they are the "safe" first purchase. Ward has 2 copies, so it rolls twice when both are in hand.

### What can be mastered

| Group | Count | Note |
|---|---|---|
| Two-rune spells | 105 | Needs a full XP bar (section 5b) |
| Grand Spells | 60 | Needs a full XP bar (section 5b) |
| House cards | 24 | 4 defaults + 20 store cards, needs a full XP bar |
| Starters | 3 | Basic Attack, Zap, Ward, needs a full XP bar |
| **Total** | **192** | |

The older cards in data/cards.json that runs no longer offer are left out (Khen confirmed).

Mastery is **final**: no reset and no COIN refund. It is bought with **COIN only** (no ad discounts).

## 5. COIN cost table

Per card, per level (normal items). Grand Spells cost 1.5x, rounded to 25.

| Level | Cost | Running total | Grand Spell | Grand running total |
|---|---|---|---|---|
| M1 | 150 | 150 | 225 | 225 |
| M2 | 200 | 350 | 300 | 525 |
| M3 | 250 | 600 | 375 | 900 |
| M4 | 300 | 900 | 450 | 1,350 |
| M5 | 400 | 1,300 | 600 | 1,950 |
| M6 | 500 | 1,800 | 750 | 2,700 |
| M7 | 600 | 2,400 | 900 | 3,600 |
| M8 | 700 | 3,100 | 1,050 | 4,650 |
| M9 | 850 | 3,950 | 1,275 | 5,925 |
| M10 | 1,000 | **4,950** | 1,500 | **7,425** |

### What it means in wins

COIN per full win today: Easy about 120, Normal about 200, Hard about 300, Nightmare about 400, Corrupted about 600.

| Goal | Normal wins | Nightmare wins |
|---|---|---|
| First level (M1) | under 1 | under 1 |
| A favourite to M6 (first jump) | about 9 | about 4.5 |
| One spell to M10 | about 25 | about 12 |
| One Grand Spell to M10 | about 37 | about 19 |
| Everything to M10 (192 items) | about 5,000 | about 2,500 |

So a player can always afford something small after a win, and a few favourites can reach M10 over a season of play, but "master everything" is out of reach. That is the point: COIN never stops having a use.

## 5b. Mastery XP bar (Khen 2026-12-15)

Each card has **one XP bar**, shared by all its copies (evolved or not). The bar must be full before the next level can be bought, and the COIN price above still applies. This replaced the "craft it once" gate.

- XP comes **only from won runs**. Every card in your deck when you win gets XP once (two Wards still get it once):

| Difficulty | XP per win |
|---|---|
| Easy | 1 |
| Normal | 2 |
| Hard | 3 |
| Nightmare | 4 |
| Corrupted | 6 |

- The bar counts total XP. A card needs **2 XP in all for M1, 4 for M2, ... 20 for M10** (each level is one more Normal win). So a card you play every run is ready for M10 after about **10 Normal wins**; COIN is then the real limit.
- XP past the current step carries on: a card with 9 XP at M1 can buy M2, M3 and M4 as soon as COIN allows.
- Numbers live in `config.json` `mastery.xp_per_win` and `mastery.xp_total`.

## 6. How strong is it? (expected procs)

Hand size starts at 3 and caps at 6. A realistic hand at turn start is 3-5 cards.

| Mastery in hand | 4 cards in hand | 6 cards in hand |
|---|---|---|
| All M3 (15%) | 0.6 procs/turn | 0.9 procs/turn |
| All M6 (30%) | 1.2 procs/turn | 1.8 procs/turn |
| All M10 (50%) | 2.0 procs/turn | 3.0 procs/turn |

Example: a full hand of M10 Fire spells (6 cards) averages about 9 Burn per turn on its own. That is very strong, but it costs about 30,000 COIN (6 different Fire spells at M10, or 150 Normal wins). Since Khen chose no cap, the cost curve is the real brake.

## 7. Balance risks and answers

| Risk | Why | Proposed answer |
|---|---|---|
| Stacking with no cap | 6 maxed cards = about 3 procs a turn | Cost curve (section 5). Keep the B/C bands small for the strongest effects (mana, draw, Fury, Poison). Watch it in the balance sim. |
| Time mana loop | Extra mana lets you play more, but you still need cards | The 6 plays per turn limit already caps how much mana can be used. Time stays 1/1/2. |
| Wisdom draw loop | A drawn card could roll too | Drawn cards don't roll until next turn (section 2). |
| Poison never fades | Passive Poison grows each turn over long boss fights | Life stays 1/1/2. Bosses that cleanse already exist. |
| Holding cards instead of playing | Passive rewards keeping cards | That's a real choice (play now or hold for the proc). Hand cap 6 stops endless hoarding. |
| Difficulty | Passives don't scale with tier, so they matter less on Nightmare | Good: they help most where players struggle. No change needed. |
| Easy becomes trivial | A maxed deck can carry Easy | Acceptable, Easy is for learning. |
| Corrupted | Corrupted foes have 2x Nightmare HP (Cleverdore 4x) | Mastery is the long-term way to beat Corrupted. Revisit the Corrupted multipliers after Mastery ships. |
| Portal shortcut | Passive damage would raise the biggest hit | Direct passive damage never counts (section 8). |
| New players | They have no Mastery and face the same foes | Enemies stay tuned for M0. Mastery is pure bonus. |

## 8. Portal: the simple rule

Khen chose the simple version (2026-12-15):

- Direct damage from a proc (the Basic Attack and Zap passives) never updates the fight's biggest hit.
- **Everything else counts as normal.** Burn, Poison and Bleed ticks count in full, even if a passive added some of the stacks. Hits boosted by passive Fury or Exposed count in full too.

No extra bookkeeping is needed in the engine: the proc's own damage just skips the biggest-hit update.

## 9. UI rules (Khen 2026-12-15)

**Small card views (hand, deck view, Library grid)**
- Nothing new on the card: no Mastery text, no description, no pips, no badge. The small card stays exactly as it is now.

**Zoomed-in card (close-up)**
- This is the only place Mastery shows: the M level (M0-M10), a 10-pip bar, and the passive line, for example *"Mastery 3: 15% at turn start, apply 1 Burn."*
- Grand Spells at M10 also show "Resonance: all three passives at once."

**Where you upgrade**
- **Only in the Library, on the title screen (main menu).** In the Library close-up: a **Master** button with the next level's cost ("M4: 300 COIN"), greyed out when you can't afford it or its XP bar isn't full yet ("Master (needs XP)"). The XP bar sits under the pips. A preview line shows the next level's chance and effect, and marks M6 and M10 as "Power jump".
- The zoomed-in card (Library, deck view and battle) also shows the XP bar under the passive line: a tube that fills toward the next level with "XP 3 / 4" beside it, green with "ready" when full. Small cards never show it.

**Battle**
- No Mastery upgrade choices or offers in battle (or anywhere during a run).
- At turn start, each card that procs pulses once and a small icon flies to the target (enemy for debuffs, you for Block, heal or Fury), then a short number pops (for example "+3 Burn"). No ember or glow particles.
- The Battle History panel gets a "Mastery" source line, so players can see how much the passives did.

**How to Play page**
- Add a short "Mastery" section next to "Evolution", explaining the difference.

## 10. Data sketch (for later, when building)

- Meta save: `mastery: { [cardOrSpellId]: level }` and `masteryXp: { [cardOrSpellId]: xp }` (the unlock gate).
- `config.json`: `mastery: { chance_per_level: 5, cost: [150, 200, ...], grand_mult: 1.5, bands: { B: 6, C: 10 } }`.
- `runes.json`: each rune gets `passive: { op, status?, amount: [A, B, C] }`.
- Starters and house cards get their own `passive` field, or point at a rune.
- The engine rolls passives in the start-of-turn step and logs them under the source "mastery".

## 11. Decisions (Khen 2026-12-15)

| # | Question | Khen's answer |
|---|---|---|
| 1 | Name | **Mastery** (M1-M10) |
| 2 | Costs | **OK:** 150 → 1,000, 4,950 to max one card; Grand Spells 1.5x (7,425) |
| 3 | Rune passives | **OK** as written in section 4 (Mind Paralyze, Ambition Cursed, Time mana included) |
| 4 | Portal bookkeeping | **Simple:** count everything except a proc's own direct damage (section 8) |
| 5 | Mixed spells | **Random pick** between the two runes on each proc |
| 6 | Grand Spell Resonance at M10 | **Keep** |
| 7 | Refund or reset | **Final**, no reset |
| 8 | Unlock gate | ~~Must be crafted at least once~~ replaced by the **Mastery XP bar** (section 5b, Khen 2026-12-15) |
| 9 | Old cards.json reward cards | **Leave out** |
| 10 | Ads | **COIN only** |
| UI | Card views | No text, pips or badge on small cards (hand, Library grid). M level, pips and description only in the zoomed-in card. No Mastery choice in battle. Upgrade only in the Library on the main menu. |

Built in PR #146. XP bar added 2026-12-15. Quick-fight test: `?enemy=<id>&deck=...&mastery=10` puts every deck card at that level.
