#!/usr/bin/env python3
"""Writes the v6 spell-crafting data: data/runes.json, data/materials.json and
data/spells.json, from the tables in design/wizard-game-design-v6-spell-crafting.docx
(sections 3, 4 and 5).

The JSON files are what the game reads. Edit numbers either here (and re-run)
or straight in the JSON. Re-running overwrites the three files.

Usage: python3 tools/build_v6_data.py
"""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data")

# ------------------------------------------------------------------ runes (3.1)
# id, name, group, house, color, trait, battle identity, event trait text
RUNES = [
    ("fire", "Fire", "base", None, "#ff6a2a", "Heat", "Damage, Burn", "burn, melt, light up"),
    ("water", "Water", "base", None, "#3aa8ff", "Flow", "Block, Weak, cleanse", "wash, douse, swim"),
    ("earth", "Earth", "base", None, "#c8964e", "Stone", "Armor, heavy hits", "dig, build, hold"),
    ("air", "Air", "base", None, "#9fe6ff", "Wind", "Draw, multi-hit, Exposed", "lift, blow, fly"),
    ("light", "Light", "base", None, "#ffd94a", "Glow", "Heal, Exposed", "reveal, bless, dispel"),
    ("shadow", "Shadow", "base", None, "#a070ff", "Hide", "Bleed, Weak, Cursed", "sneak, scare, hide"),
    ("life", "Life", "base", None, "#62dc6a", "Grow", "Mend, Poison", "grow, heal, calm animals"),
    ("mind", "Mind", "base", None, "#ff7ad9", "Charm", "Foresight, draw, Frail, Paralyze", "read, persuade, solve"),
    ("courage", "Courage", "house", "griffindale", "#ff4a3a", "Bold", "Fury, Power", "dare, inspire"),
    ("wisdom", "Wisdom", "house", "ravencrest", "#5a8aff", "Lore", "Foresight, draw", "recall, decode"),
    ("loyalty", "Loyalty", "house", "huffleball", "#ffc21a", "Friend", "Bond, Block, Mend", "befriend, rally"),
    ("ambition", "Ambition", "house", "slytherwyn", "#3ac878", "Cunning", "Ritual, Bleed, Cursed", "bargain, bluff"),
    ("time", "Time", "rare", None, "#d8c8ff", "Rewind", "Mana next turn, Stun, replay", "undo, hurry, wait"),
    ("void", "Void", "rare", None, "#b04aff", "Unmake", "Ignore Block, Vanish, big hits", "erase, unseal"),
]

# ------------------------------------------------------------------ materials (4.1)
MATERIALS = [
    ("ember_coal", "Ember Coal", "fire", "Glowing lump of coal, warm to touch"),
    ("dragon_pepper", "Dragon Pepper", "fire", "Tiny red pepper that puffs smoke"),
    ("dew_pearl", "Dew Pearl", "water", "Pearl of water that never spills"),
    ("river_reed", "River Reed", "water", "Blue reed that hums when blown"),
    ("iron_ore", "Iron Ore", "earth", "Grey ore with silver flecks"),
    ("clay_clump", "Clay Clump", "earth", "Red clay that keeps any shape"),
    ("breeze_feather", "Breeze Feather", "air", "White feather that floats upward"),
    ("cloud_fluff", "Cloud Fluff", "air", "A handful of cloud in a jar"),
    ("sun_honey", "Sun Honey", "light", "Honey that glows like a lamp"),
    ("glow_crystal", "Glow Crystal", "light", "Small crystal with a soft light"),
    ("night_ink", "Night Ink", "shadow", "Ink so dark it swallows light"),
    ("shade_moss", "Shade Moss", "shadow", "Moss that grows only in shadows"),
    ("heartwood_sap", "Heartwood Sap", "life", "Golden sap that smells like spring"),
    ("mandrake_root", "Mandrake Root", "life", "Grumpy little root with a face"),
    ("owl_quill", "Owl Quill", "mind", "Feather quill that writes by itself"),
    ("dream_dust", "Dream Dust", "mind", "Sparkly dust from a sleeping student"),
    ("house_thread", "House Thread", "house", "Spool of thread in your house colors"),
    ("hourglass_sand", "Hourglass Sand", "time", "Sand that falls upward"),
    ("starless_shard", "Starless Shard", "void", "Black glass with no reflection"),
    ("moonsilver", "Moonsilver", "rare", "Liquid silver that moves on its own"),
]


# ------------------------------------------------------------------ effect helpers
def dmg(n, times=None, **kw):
    o = {"op": "damage", "amount": n}
    if times is not None:
        o["times"] = times
    o.update(kw)
    return o


def blk(n, **kw):
    return {"op": "block", "amount": n, **kw}


def arm(n):
    return {"op": "armor", "amount": n}


def draw(n, **kw):
    return {"op": "draw", "amount": n, **kw}


def ap(status, n):
    return {"op": "apply", "status": status, "amount": n}


def gain(status, n):
    return {"op": "gain", "status": status, "amount": n}


def heal(n):
    return {"op": "heal", "amount": n}


def fs(n):
    return {"op": "foresight", "amount": n}


def mana(n):
    return {"op": "mana", "amount": n}


def bond(n):
    return gain("bond", n)


# ------------------------------------------------------------------ spells (5.1, 5.2)
# (number, rune a, rune b, name, cost, text, effects, keywords, hp_cost)
# All 105 two-rune spells of the design doc (sections 5.1 to 5.3).
S = []


def sp(no, a, b, name, cost, text, effects, kw=(), hp=0):
    S.append((no, a, b, name, cost, text, effects, list(kw), hp))


# base x base
sp(1, "fire", "fire", "Inferno", 2, "Deal 3 damage. Apply 3 Burn.", [dmg(3), ap("burn", 3)])
sp(2, "water", "water", "Tidal Wall", 1, "Gain 5 Block.", [blk(5)])
sp(3, "earth", "earth", "Bedrock", 2, "Gain 5 armor.", [arm(5)])
sp(4, "air", "air", "Gale", 1, "Deal 1 damage twice. Draw 1 card.", [dmg(1, 2), draw(1)])
sp(5, "light", "light", "Radiance", 2, "Heal 2. Apply 2 Exposed.", [heal(2), ap("exposed", 2)])
sp(6, "shadow", "shadow", "Nightfall", 1, "Apply 2 Bleed and 1 Weak.", [ap("bleed", 2), ap("weak", 1)])
sp(7, "life", "life", "Bloom", 1, "Mend 3.", [gain("mend", 3)])
sp(8, "mind", "mind", "Clarity", 1, "Foresight 2. Draw 2 cards.", [fs(2), draw(2)])
sp(11, "fire", "water", "Steam Burst", 1, "Deal 2 damage. Apply 1 Weak.", [dmg(2), ap("weak", 1)])
sp(12, "fire", "earth", "Magma Fist", 2, "Deal 5 damage. Gain 2 armor.", [dmg(5), arm(2)])
sp(13, "fire", "air", "Fire Whirl", 1, "Deal 1 damage three times.", [dmg(1, 3)])
sp(14, "fire", "light", "Sunflare", 1, "Deal 3 damage. Apply 1 Exposed.", [dmg(3), ap("exposed", 1)])
sp(15, "fire", "shadow", "Black Flame", 1, "Apply 2 Burn and 1 Bleed.", [ap("burn", 2), ap("bleed", 1)])
sp(16, "fire", "life", "Phoenix Spark", 2, "Deal 3 damage. Heal 2.", [dmg(3), heal(2)])
sp(17, "fire", "mind", "Focused Flare", 1, "Deal 3 damage. If the enemy has Burn, draw 1 card.", [dmg(3), draw(1, only="foe_has:burn")])
sp(20, "water", "earth", "Mud Wall", 1, "Gain 3 Block and 1 armor.", [blk(3), arm(1)])
sp(21, "water", "air", "Rain Squall", 1, "Gain 2 Block. Draw 1 card.", [blk(2), draw(1)])
sp(22, "water", "light", "Healing Spring", 1, "Heal 2. Remove your Poison and Bleed.", [heal(2), {"op": "cleanse", "statuses": ["poison", "bleed"]}])
sp(23, "water", "shadow", "Undertow", 1, "Apply 2 Weak. Gain 1 Block.", [ap("weak", 2), blk(1)])
sp(24, "water", "life", "Dewfall", 1, "Gain 3 Block. Mend 1.", [blk(3), gain("mend", 1)])
sp(25, "water", "mind", "Mirror Pool", 1, "Gain 3 Block. Foresight 2.", [blk(3), fs(2)])
sp(28, "earth", "air", "Dust Devil", 1, "Deal 2 damage. Apply 2 Exposed.", [dmg(2), ap("exposed", 2)])
sp(29, "earth", "light", "Crystal Shield", 2, "Gain 4 Block and 2 armor.", [blk(4), arm(2)])
sp(30, "earth", "shadow", "Grave Grasp", 1, "Apply 1 Paralyze and 1 Bleed.", [ap("paralyze", 1), ap("bleed", 1)])
sp(31, "earth", "life", "Ironbark", 2, "Gain 3 armor. Mend 2.", [arm(3), gain("mend", 2)])
sp(32, "earth", "mind", "Rune Wall", 1, "Gain 2 armor. Foresight 1.", [arm(2), fs(1)])
sp(35, "air", "light", "Dawn Breeze", 0, "Draw 1 card. Heal 1.", [draw(1), heal(1)])
sp(36, "air", "shadow", "Whisperwind", 1, "Apply 1 Weak and 1 Exposed. Draw 1 card.", [ap("weak", 1), ap("exposed", 1), draw(1)])
sp(37, "air", "life", "Pollen Gust", 1, "Apply 2 Poison. Draw 1 card.", [ap("poison", 2), draw(1)])
sp(38, "air", "mind", "Swift Thought", 0, "Draw 2 cards. Vanish.", [draw(2)], ["vanish"])
sp(41, "light", "shadow", "Twilight", 1, "Deal 2 damage. Apply 1 Bleed. Heal 1.", [dmg(2), ap("bleed", 1), heal(1)])
sp(42, "light", "life", "Blessing", 1, "Heal 2. Mend 1.", [heal(2), gain("mend", 1)])
sp(43, "light", "mind", "Insight", 1, "Foresight 2. Apply 2 Exposed.", [fs(2), ap("exposed", 2)])
sp(46, "shadow", "life", "Rot", 1, "Apply 3 Poison.", [ap("poison", 3)])
sp(47, "shadow", "mind", "Nightmare", 1, "Apply 2 Weak and 1 Paralyze.", [ap("weak", 2), ap("paralyze", 1)])
sp(50, "life", "mind", "Calm Mind", 1, "Mend 2. Foresight 1.", [gain("mend", 2), fs(1)])

# Courage (Griffindale)
sp(56, "courage", "courage", "Lionheart", 2, "Gain 2 Power. Vanish.", [gain("power", 2)], ["vanish"])
sp(57, "courage", "fire", "Brave Blaze", 1, "Deal 3 damage. Apply 1 Burn. Fury.", [dmg(3), ap("burn", 1)], ["fury"])
sp(58, "courage", "water", "Valiant Tide", 1, "Deal 1 damage. Gain 3 Block. Fury.", [dmg(1), blk(3)], ["fury"])
sp(59, "courage", "earth", "Shield Charge", 2, "Deal 3 damage. Gain 3 armor. Fury.", [dmg(3), arm(3)], ["fury"])
sp(60, "courage", "air", "Battle Cry", 0, "Draw 1 card. Your next attack this turn deals +2 damage.", [draw(1), gain("next_attack", 2)])
sp(61, "courage", "light", "Righteous Strike", 1, "Deal 3 damage. Apply 1 Exposed. If it was already Exposed, deal 2 more.",
   [dmg(3, **{"if": "foe_has:exposed", "alt": 5}), ap("exposed", 1)])
sp(62, "courage", "shadow", "Daring Feint", 1, "Deal 2 damage. Apply 2 Weak. Fury.", [dmg(2), ap("weak", 2)], ["fury"])
sp(63, "courage", "life", "Second Wind", 1, "Heal 2. Your next attack this turn deals +2 damage.", [heal(2), gain("next_attack", 2)])
sp(64, "courage", "mind", "Battle Plan", 1, "Foresight 2. Your attacks this turn gain Fury.", [fs(2), gain("battle_plan", 1)])

# Wisdom (Ravencrest)
sp(67, "wisdom", "wisdom", "Grand Library", 1, "Foresight 3. Draw 2 cards. Vanish.", [fs(3), draw(2)], ["vanish"])
sp(68, "wisdom", "fire", "Starfire", 1, "Deal 2 damage. Apply 2 Burn. Foresight 1.", [dmg(2), ap("burn", 2), fs(1)])
sp(69, "wisdom", "water", "Frostbind", 2, "Stun the enemy. Vanish.", [ap("stun", 1)], ["vanish"])
sp(70, "wisdom", "earth", "Tome Wall", 1, "Gain 1 armor for each card in your hand (max 4).", [{"op": "armor", "amount": "hand_max4"}])
sp(71, "wisdom", "air", "Page Storm", 1, "Draw 2 cards. Deal 1 damage for each card in your hand.", [draw(2), dmg(1, "hand")])
sp(72, "wisdom", "light", "Revelation", 1, "Apply 2 Exposed. Foresight 2.", [ap("exposed", 2), fs(2)])
sp(73, "wisdom", "shadow", "Doubt Charm", 1, "Apply 1 Weak and 1 Frail. Draw 1 card.", [ap("weak", 1), ap("frail", 1), draw(1)])
sp(74, "wisdom", "life", "Herbology", 1, "Mend 2. Foresight 2.", [gain("mend", 2), fs(2)])
sp(75, "wisdom", "mind", "Eureka", 1, "Draw 2 cards. Next turn, gain 1 mana.", [draw(2), gain("mana_next", 1)])

# Loyalty (Huffleball)
sp(78, "loyalty", "loyalty", "Loyal Bond", 2, "Bond 3.", [bond(3)])
sp(79, "loyalty", "fire", "Hearthfire", 1, "Bond 2. While the Hearth Spirit is here, it also applies 1 Burn each turn.", [bond(2), gain("spirit_burn", 1)])
sp(80, "loyalty", "water", "Sett Spring", 1, "Gain 3 Block. Bond 1.", [blk(3), bond(1)])
sp(81, "loyalty", "earth", "Burrow Down", 2, "Gain 4 armor. Bond 1.", [arm(4), bond(1)])
sp(82, "loyalty", "air", "Kindred Breeze", 1, "Bond 1. Draw 2 cards.", [bond(1), draw(2)])
sp(83, "loyalty", "light", "Warm Lantern", 1, "Heal 2. Bond 1.", [heal(2), bond(1)])
sp(84, "loyalty", "shadow", "Kept Secret", 1, "Apply 2 Weak. Bond 1.", [ap("weak", 2), bond(1)])
sp(85, "loyalty", "life", "Garden Friends", 1, "Apply 2 Poison. Mend 1. Bond 1.", [ap("poison", 2), gain("mend", 1), bond(1)])
sp(86, "loyalty", "mind", "Kind Words", 0, "Bond 1. Foresight 1.", [bond(1), fs(1)])

# Ambition (Slytherwyn): Ritual spells cost HP instead of mana
sp(89, "ambition", "ambition", "Grand Ambition", 0, "Ritual. Gain 2 mana. Draw 2 cards.", [mana(2), draw(2)], ["ritual"], hp=2)
sp(90, "ambition", "fire", "Blood Flame", 0, "Ritual. Deal 4 damage. Apply 2 Burn.", [dmg(4), ap("burn", 2)], ["ritual"], hp=1)
sp(91, "ambition", "water", "Poisoned Chalice", 1, "Apply 2 Bleed. Gain 2 Block.", [ap("bleed", 2), blk(2)])
sp(92, "ambition", "earth", "Shed Skin", 0, "Ritual. Gain 5 armor.", [arm(5)], ["ritual"], hp=2)
sp(93, "ambition", "air", "Coil", 1, "Apply 1 Paralyze. If the enemy has Bleed, draw 1 card.", [ap("paralyze", 1), draw(1, only="foe_has:bleed")])
sp(94, "ambition", "light", "Gilded Fang", 1, "Deal 2 damage. Apply 1 Exposed and 1 Bleed.", [dmg(2), ap("exposed", 1), ap("bleed", 1)])
sp(95, "ambition", "shadow", "Withering Curse", 2, "Apply 2 Cursed.", [ap("cursed", 2)])
sp(96, "ambition", "life", "Leeching Bite", 1, "Deal 2 damage. Apply 1 Bleed. Heal 1.", [dmg(2), ap("bleed", 1), heal(1)])
sp(97, "ambition", "mind", "Silver Tongue", 0, "Ritual. Apply 1 Weak. Draw 2 cards.", [ap("weak", 1), draw(2)], ["ritual"], hp=1)


# Time and Void (rare runes) and the cross-house spells (5.3)
def pierce(n):
    return {"op": "damage", "amount": n, "pierce": True}


def strip(armor=False):
    return {"op": "strip", "status": "armor"} if armor else {"op": "strip"}


sp(9, "time", "time", "Time Stop", 2, "Stun the enemy. Vanish.", [ap("stun", 1)], ["vanish"])
sp(10, "void", "void", "Oblivion", 2, "Deal 7 damage, ignoring Block. Vanish.", [pierce(7)], ["vanish"])
sp(18, "fire", "time", "Ember Clock", 1, "Apply 2 Burn. At the start of your next turn, apply 2 Burn again.", [ap("burn", 2), gain("ember_clock", 2)])
sp(19, "fire", "void", "Ash to Dust", 2, "Deal 4 damage. If the enemy has Burn, deal 4 more and remove its Burn.",
   [dmg(4), dmg(4, only="foe_has:burn"), {"op": "remove", "status": "burn"}])
sp(26, "water", "time", "Ebb and Flow", 1, "Gain 3 Block. Next turn, gain 1 mana.", [blk(3), gain("mana_next", 1)])
sp(27, "water", "void", "Drown", 2, "Deal 3 damage. Apply 2 Weak and 1 Paralyze.", [dmg(3), ap("weak", 2), ap("paralyze", 1)])
sp(33, "earth", "time", "Fossil Ward", 1, "Gain 3 Block. This Block does not disappear next turn.", [blk(3), gain("retain", 1)])
sp(34, "earth", "void", "Sinkhole", 2, "Remove all enemy Block and armor. Deal 4 damage.", [strip(True), dmg(4)])
sp(39, "air", "time", "Tailwind", 1, "Draw 2 cards. Your next spell this turn costs 1 less.", [draw(2), gain("discount", 1)])
sp(40, "air", "void", "Vacuum", 1, "Remove all enemy Block. Deal 2 damage. Draw 1 card.", [strip(), dmg(2), draw(1)])
sp(44, "light", "time", "Dawn Again", 2, "Heal 3. Next turn, gain 1 mana.", [heal(3), gain("mana_next", 1)])
sp(45, "light", "void", "Eclipse", 1, "Apply 3 Exposed and 1 Weak.", [ap("exposed", 3), ap("weak", 1)])
sp(48, "shadow", "time", "Withering Hour", 2, "Apply 2 Cursed.", [ap("cursed", 2)])
sp(49, "shadow", "void", "Hollow Cut", 2, "Deal 3 damage. Apply 3 Bleed.", [dmg(3), ap("bleed", 3)])
sp(51, "life", "time", "Regrowth", 1, "Heal 1. Mend 2.", [heal(1), gain("mend", 2)])
sp(52, "life", "void", "Life Drain", 2, "Deal 3 damage. Heal 3.", [dmg(3), heal(3)])
sp(53, "mind", "time", "Precognition", 1, "Foresight 3. Next turn, gain 1 mana.", [fs(3), gain("mana_next", 1)])
sp(54, "mind", "void", "Mindbreak", 1, "Apply 2 Frail and 2 Weak.", [ap("frail", 2), ap("weak", 2)])
sp(55, "time", "void", "Paradox", 2, "Play the last spell you played this turn again, for free.", [{"op": "replay"}])
sp(65, "courage", "time", "Charge Again", 1, "Deal 2 damage twice. Fury.", [dmg(2, 2)], ["fury"])
sp(66, "courage", "void", "Reckless Smite", 2, "Deal 6 damage, ignoring Block. Fury.", [pierce(6)], ["fury"])
sp(76, "wisdom", "time", "Prophecy", 1, "Foresight 4. Next turn, draw 1 extra card.", [fs(4), gain("draw_next", 1)])
sp(77, "wisdom", "void", "Forbidden Text", 2, "Deal 2 damage for each card in your hand. Vanish.", [dmg("hand_x2")], ["vanish"])
sp(87, "loyalty", "time", "Old Friends", 1, "Add 2 turns to your Bond. Next turn, gain 1 mana.", [bond(2), gain("mana_next", 1)])
sp(88, "loyalty", "void", "Unbreakable", 2, "Gain 6 Block. This Block does not disappear next turn.", [blk(6), gain("retain", 1)])
sp(98, "ambition", "time", "Borrowed Time", 0, "Ritual. Gain 3 mana. Vanish.", [mana(3)], ["ritual", "vanish"], hp=2)
sp(99, "ambition", "void", "Soul Bargain", 0, "Ritual. Deal 9 damage. Vanish.", [dmg(9)], ["ritual", "vanish"], hp=3)
sp(100, "courage", "wisdom", "Scholar Knight", 1, "Deal 3 damage. Foresight 2. Fury.", [dmg(3), fs(2)], ["fury"])
sp(101, "courage", "loyalty", "Shield Brothers", 1, "Gain 4 Block. Bond 1. Fury.", [blk(4), bond(1)], ["fury"])
sp(102, "courage", "ambition", "Glory Hound", 0, "Ritual. Deal 5 damage. Gain 1 Power.", [dmg(5), gain("power", 1)], ["ritual"], hp=1)
sp(103, "wisdom", "loyalty", "Study Group", 1, "Draw 2 cards. Bond 1.", [draw(2), bond(1)])
sp(104, "wisdom", "ambition", "Cunning Plan", 1, "Foresight 3. Apply 2 Bleed.", [fs(3), ap("bleed", 2)])
sp(105, "loyalty", "ambition", "Friendly Rivalry", 1, "Gain 4 Block. Apply 2 Bleed.", [blk(4), ap("bleed", 2)])


# ------------------------------------------------------------------ Grand Spells (5.4)
# (runes, name, cost, text, effects, keywords, hp_cost). Three runes each.
# All 16 Grand Spells of the design doc (5.4). The Time and Void ones need
# rare runes; Forbidden Pact needs Ambition.
G = []
BAD = ["burn", "poison", "bleed", "cursed", "weak", "exposed", "frail", "stun", "paralyze", "web"]


def grand(runes, name, cost, text, effects, kw=(), hp=0):
    G.append((runes, name, cost, text, effects, list(kw), hp))


grand(["fire", "air", "light"], "Sunburst", 3, "Deal 3 damage. Apply 3 Burn and 2 Exposed.", [dmg(3), ap("burn", 3), ap("exposed", 2)])
grand(["fire", "water", "air"], "Thunderstorm", 3, "Deal 2 damage four times.", [dmg(2, 4)])
grand(["water", "earth", "life"], "Great Garden", 3, "Gain 5 armor. Mend 3.", [arm(5), gain("mend", 3)])
grand(["water", "light", "life"], "Fountain of Youth", 3, "Heal 5. Remove all your bad statuses. Vanish.",
      [heal(5), {"op": "cleanse", "statuses": BAD}], ["vanish"])
grand(["earth", "shadow", "life"], "Graveroot", 3, "Apply 4 Poison and 2 Paralyze.", [ap("poison", 4), ap("paralyze", 2)])
grand(["light", "shadow", "mind"], "Twilight Mind", 3, "Apply 3 Exposed and 3 Weak. Draw 1 card.", [ap("exposed", 3), ap("weak", 3), draw(1)])
grand(["courage", "fire", "earth"], "Dragonheart", 3, "Gain 2 Power. Deal 4 damage. Fury.", [gain("power", 2), dmg(4), gain("fury", 1)])
grand(["wisdom", "mind", "light"], "Omniscience", 3, "Foresight 5. Draw 3 cards. Vanish.", [fs(5), draw(3)], ["vanish"])
grand(["water", "mind", "time"], "Tide of Ages", 3, "Gain 6 Block. Your Block does not disappear for the rest of this fight. Vanish.",
      [blk(6), gain("barricade", 1)], ["vanish"])
grand(["fire", "earth", "void"], "Meteor", 3, "Deal 10 damage. Vanish.", [dmg(10)], ["vanish"])
grand(["earth", "light", "time"], "Sun Clock", 3, "For the rest of this fight, gain 1 extra mana each turn. Vanish.",
      [{"op": "power", "trigger": "turn_start", "ops": [mana(1)]}], ["vanish"])
grand(["air", "mind", "time"], "Haste", 3, "Draw 3 cards. Gain 2 mana. Vanish.", [draw(3), mana(2)], ["vanish"])
grand(["air", "shadow", "void"], "Phantom Step", 2, "Gain 8 Block. The enemy's next attack misses.", [blk(8), gain("evade", 1)])
grand(["shadow", "mind", "void"], "Nightmare Realm", 3, "Stun the enemy. Apply 3 Weak and 2 Cursed. Vanish.",
      [ap("stun", 1), ap("weak", 3), ap("cursed", 2)], ["vanish"])
grand(["ambition", "shadow", "void"], "Forbidden Pact", 0, "Ritual. Apply 3 Cursed and 3 Bleed. Vanish.",
      [ap("cursed", 3), ap("bleed", 3)], ["ritual", "vanish"], hp=3)
grand(["loyalty", "life", "earth"], "Ancient Grove", 3, "Bond 5. While the Hearth Spirit is here, it also Mends 1 each turn.",
      [bond(5), gain("spirit_mend", 1)])


def slug(name):
    return re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")


def card_type(effects):
    ops = {e["op"] for e in effects}
    if ops <= {"block", "armor", "gain", "heal", "cleanse"} and ops & {"block", "armor"}:
        return "ward"
    if ops <= {"gain", "heal", "cleanse"}:
        return "growth"
    return "spell"


def main():
    rune_by = {r[0]: r for r in RUNES}
    runes = []
    for rid, name, group, house, color, trait, battle, event in RUNES:
        mats = [m[0] for m in MATERIALS if m[2] == rid]
        if group == "base":
            recipe = {"any_of": mats, "count": 3}
        elif group == "house":
            recipe = {"house_thread": 2, "any_base": 1}
        elif rid == "time":
            recipe = {"hourglass_sand": 2, "moonsilver": 1}
        else:
            recipe = {"starless_shard": 2, "moonsilver": 1}
        runes.append({"id": rid, "name": name, "group": group, "house": house, "color": color, "trait": trait,
                      "battle": battle, "event": event, "recipe": recipe})
    mats = [{"id": i, "name": n, "rune": r, "look": l} for i, n, r, l in MATERIALS]
    spells = []
    for no, a, b, name, cost, text, effects, kw, hp in sorted(S, key=lambda x: x[0]):
        house = rune_by[a][3] or rune_by[b][3] or "neutral"
        spells.append({
            "id": f"sp_{slug(name)}", "no": no, "name": name, "runes": [a, b], "house": house,
            "type": card_type(effects), "cost": cost, "hp_cost": hp, "text": text, "keywords": kw, "effects": effects,
        })
    grands = []
    for rs, name, cost, text, effects, kw, hp in G:
        house = next((rune_by[r][3] for r in rs if rune_by[r][3]), None) or "neutral"
        grands.append({
            "id": f"gs_{slug(name)}", "name": name, "runes": rs, "house": house, "grand": True,
            "type": card_type(effects), "cost": cost, "hp_cost": hp, "text": text, "keywords": kw, "effects": effects,
        })
    for fname, data in (("runes.json", runes), ("materials.json", mats), ("spells.json", spells), ("grand_spells.json", grands)):
        with open(os.path.join(OUT, fname), "w") as f:
            json.dump(data, f, indent=1)
            f.write("\n")
    print(f"{len(runes)} runes, {len(mats)} materials, {len(spells)} spells, {len(grands)} grand spells")


if __name__ == "__main__":
    main()
