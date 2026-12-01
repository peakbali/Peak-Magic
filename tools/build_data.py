#!/usr/bin/env python3
"""One-time importer: turns the design workbook (v5 .docx) into data/*.json.

The JSON files in data/ are the source of truth for the game. Edit them
directly. Re-running this script OVERWRITES cards/relics/wands/potions/
familiars/statuses/keywords json with what the docx says plus the mechanics
written below, so only re-run it if you change the workbook itself.

Usage: python3 tools/build_data.py path/to/workbook.docx
Needs: pip install python-docx
"""
import json
import os
import re
import sys

import docx
from docx.oxml.ns import qn

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data")


def doc_lines(path):
    d = docx.Document(path)

    def ptext(p):
        s = ""
        for r in p.iter(qn("w:r")):
            rpr = r.find(qn("w:rPr"))
            if rpr is not None:
                st = rpr.find(qn("w:strike"))
                if st is not None and st.get(qn("w:val")) not in ("0", "false"):
                    continue  # struck-through = replaced answer
            for t in r.iter(qn("w:t")):
                s += t.text or ""
        return s

    out = []
    for el in d.element.body.iterchildren():
        if el.tag == qn("w:p"):
            t = ptext(el)
            if t.strip():
                out.append(("p", [t]))
        elif el.tag == qn("w:tbl"):
            for tr in el.iter(qn("w:tr")):
                cells = [" ".join(ptext(p) for p in tc.iter(qn("w:p"))).strip() for tc in tr.iter(qn("w:tc"))]
                out.append(("row", cells))
    return out


def clean(s):
    s = s.replace("[C]", "").replace("–", "-").replace("’", "'")
    return re.sub(r"\s+", " ", s).strip()


# ---------------------------------------------------------------- helpers
def dmg(n, times=None, alt=None, cond=None):
    o = {"op": "damage", "amount": n}
    if times is not None:
        o["times"] = times
    if cond:
        o["if"] = cond
        if alt is not None:
            o["alt"] = alt
    return o


def blk(n, alt=None, cond=None):
    o = {"op": "block", "amount": n}
    if cond:
        o["if"] = cond
        if alt is not None:
            o["alt"] = alt
    return o


def arm(n, alt=None, cond=None):
    o = {"op": "armor", "amount": n}
    if cond:
        o["if"] = cond
        if alt is not None:
            o["alt"] = alt
    return o


def app(st, n, cond=None):
    o = {"op": "apply", "status": st, "amount": n}
    if cond:
        o["if"] = cond
    return o


def gain(st, n, cond=None):
    o = {"op": "gain", "status": st, "amount": n}
    if cond:
        o["if"] = cond
    return o


def draw(n, alt=None, cond=None, free=False):
    o = {"op": "draw", "amount": n}
    if cond:
        o["if"] = cond
        if alt is not None:
            o["alt"] = alt
    if free:
        o["free"] = True
    return o


def mana(n, alt=None, cond=None):
    o = {"op": "mana", "amount": n}
    if cond:
        o["if"] = cond
        if alt is not None:
            o["alt"] = alt
    return o


def heal(n):
    return {"op": "heal", "amount": n}


def hit(n):
    return {"op": "hit", "amount": n}


def fs(n):
    return {"op": "foresight", "amount": n}


def bond(n):
    return {"op": "bond", "amount": n}


def power(trigger, ops, **kw):
    o = {"op": "power", "trigger": trigger, "ops": ops}
    o.update(kw)
    return o


def mod(key, val=1):
    return {"op": "mod", "key": key, "value": val}


def rep(n, ops):
    return {"op": "repeat", "times": n, "ops": ops}


def op(name, **kw):
    o = {"op": name}
    o.update(kw)
    return o


# Card mechanics: id -> (effects, upgrade) where upgrade is a dict of overrides:
# effects / cost / hp_cost / add_kw / drop_kw / cost_mod
M = {
    # ----- neutral
    "001": ([dmg(2)], {"effects": [dmg(3)]}),
    "002": ([blk(2)], {"effects": [blk(3)]}),
    "003": ([draw(1)], {"add_kw": ["echo"]}),
    "004": ([mana(1)], {"effects": [mana(2)]}),
    "005": ([dmg(1, times=3)], {"effects": [dmg(1, times=4)]}),
    "006": ([app("weak", 1), blk(1)], {"effects": [app("weak", 2), blk(2)]}),
    "007": ([arm(4)], {"effects": [arm(6)]}),
    "008": ([dmg(1), draw(1)], {"effects": [dmg(2), draw(1)]}),
    "009": ([dmg(2, alt=5, cond="channeled")], {"effects": [dmg(2, alt=7, cond="channeled")]}),
    "010": ([blk(3), gain("thorns", 2)], {"effects": [blk(4), gain("thorns", 3)]}),
    "011": ([power("turn_start", [blk(1)])], {"effects": [power("turn_start", [blk(2)])]}),
    "012": ([dmg("rnd(1,6)")], {"effects": [dmg("rnd(3,6)")]}),
    "013": ([dmg(7)], {"effects": [dmg(9)]}),
    "014": ([], {}),
    "015": ([dmg(2, alt=3, cond="first_cast")], {"effects": [dmg(3, alt=4, cond="first_cast")]}),
    "016": ([blk(1), draw(1)], {"effects": [blk(2), draw(1)]}),
    "017": ([op("discard_choose", amount=1), draw(1)], {"effects": [op("discard_choose", amount=1), draw(2)]}),
    "018": ([app("weak", 1), draw(1)], {"effects": [app("weak", 2), draw(1)]}),
    "019": ([blk(3)], {"effects": [blk(4)], "drop_kw": ["fleeting"]}),
    "020": ([dmg(1), app("exposed", 1)], {"effects": [dmg(2), app("exposed", 1)]}),
    "021": ([dmg(2)], {"effects": [dmg(3)]}),
    "022": ([arm(2)], {"effects": [arm(3)]}),
    "023": ([blk(2), draw(1)], {"effects": [blk(3), draw(1)]}),
    "024": ([op("recall_hand")], {"cost": 0}),
    "025": ([dmg(1, alt=4, cond="overflow:3")], {"effects": [dmg(1, alt=5, cond="overflow:3")]}),
    "026": ([app("weak", 1), app("exposed", 1)], {"effects": [app("weak", 2), app("exposed", 1)]}),
    "027": ([dmg(1)], {"effects": [dmg(2)]}),
    "028": ([blk(2, alt=4, cond="first_cast")], {"effects": [blk(3, alt=5, cond="first_cast")]}),
    "029": ([gain("power", 1)], {"cost": 0}),
    "030": ([mod("extra_draw", 1)], {"cost": 1}),
    "031": ([dmg("block")], {"cost": 0}),
    "032": ([power("turn_start", [mana(1)], every=2)], {"cost": 0}),
    "033": ([op("replay_last")], {"cost": 0}),
    "034": ([power("card_played", [hit(2)], count=3)], {"effects": [power("card_played", [hit(3)], count=3)]}),
    "035": ([dmg("played*3")], {"cost": 2}),
    "036": ([gain("phoenix", 4)], {"effects": [gain("phoenix", 6)]}),
    "037": ([], {}),
    "038": ([], {}),
    "039": ([], {}),
    "040": ([], {}),
    "041": ([mana(3), draw(2)], {"effects": [mana(3), draw(3)]}),
    "042": ([mod("cost_minus", 1)], {"cost": 2}),
    # ----- Griffindale
    "101": ([dmg(3)], {"effects": [dmg(4)]}),
    "102": ([app("weak", 2), gain("focus", 1)], {"effects": [app("weak", 3), gain("focus", 1)]}),
    "103": ([dmg(1)], {"effects": [dmg(2)]}),
    "104": ([blk(2), gain("focus", 1)], {"effects": [blk(3), gain("focus", 1)]}),
    "105": ([gain("next_attack", 2), draw(1)], {"effects": [gain("next_attack", 3), draw(1)]}),
    "106": ([dmg(2, alt=4, cond="brave")], {"effects": [dmg(3, alt=5, cond="brave")]}),
    "107": ([dmg(2, times=2)], {"effects": [dmg(3, times=2)]}),
    "108": ([blk(2, alt=5, cond="brave")], {"effects": [blk(3, alt=6, cond="brave")]}),
    "109": ([dmg(2), app("exposed", 2)], {"effects": [dmg(3), app("exposed", 2)]}),
    "110": ([app("weak", 1), app("exposed", 1)], {"effects": [app("weak", 2), app("exposed", 2)]}),
    "111": ([power("turn_start", [gain("fury", 1)])], {"cost": 1}),
    "112": ([dmg(4, alt=6, cond="enemy:exposed")], {"effects": [dmg(5, alt=7, cond="enemy:exposed")]}),
    "113": ([dmg(2, alt=4, cond="attacked")], {"effects": [dmg(3, alt=5, cond="attacked")]}),
    "114": ([blk(4), gain("focus", 1)], {"effects": [blk(5), gain("focus", 1)]}),
    "115": ([mod("brave_attack", 1)], {"cost": 0}),
    "116": ([blk(3), gain("next_turn_attack", 2)], {"effects": [blk(4), gain("next_turn_attack", 2)]}),
    "117": ([dmg(1, times=2)], {"effects": [dmg(1, times=3)]}),
    "118": ([mana(1)], {"effects": [mana(2)]}),
    "119": ([dmg(3), app("weak", 2)], {"effects": [dmg(4), app("weak", 2)]}),
    "120": ([arm(3, alt=5, cond="brave")], {"effects": [arm(4, alt=6, cond="brave")]}),
    "121": ([app("exposed", 2), draw(1)], {"effects": [app("exposed", 3), draw(1)]}),
    "122": ([dmg("fury*2")], {"effects": [dmg("fury*3")]}),
    "123": ([blk("missing_hp")], {"cost": 1}),
    "124": ([mod("block_keep", 3)], {"cost": 1}),
    "125": ([dmg(6), app("exposed", 2)], {"effects": [dmg(8), app("exposed", 2)]}),
    "126": ([gain("power", 1)], {"cost": 0}),
    "127": ([dmg(2, times="x")], {"effects": [dmg(2, times="x+1")]}),
    "128": ([blk(5), gain("focus", 2)], {"effects": [blk(6), gain("focus", 2)]}),
    "129": ([power("turn_start", [gain("power", 1)])], {"cost": 2}),
    "130": ([dmg(10)], {"effects": [dmg(12)]}),
    "131": ([power("apply_exposed", [gain("power", 1)])], {"cost": 1}),
    "132": ([power("turn_start", [gain("fury", 1), blk(2)])], {"cost": 2}),
    "133": ([dmg(4, times="1+power")], {"effects": [dmg(5, times="1+power")]}),
    "134": ([gain("double_damage", 1)], {"cost": 1}),
    # ----- Ravencrest
    "201": ([fs(2), draw(1)], {"effects": [fs(3), draw(1)]}),
    "202": ([dmg(2), app("burn", 2)], {"effects": [dmg(3), app("burn", 2)]}),
    "203": ([app("burn", 1)], {"effects": [app("burn", 2)]}),
    "204": ([blk(2), fs(1)], {"effects": [blk(3), fs(1)]}),
    "205": ([dmg(2, alt=4, cond="overflow:2")], {"effects": [dmg(3, alt=5, cond="overflow:2")]}),
    "206": ([draw(2)], {"cost": 0}),
    "207": ([app("weak", 2), fs(1)], {"effects": [app("weak", 3), fs(1)]}),
    "208": ([app("burn", 3)], {"effects": [app("burn", 4)]}),
    "209": ([app("weak", 1), app("frail", 1)], {"effects": [app("weak", 2), app("frail", 1)]}),
    "210": ([app("stun", 1)], {"cost": 1}),
    "211": ([rep(2, [dmg(1), app("burn", 1)])], {"effects": [rep(3, [dmg(1), app("burn", 1)])]}),
    "212": ([power("turn_start", [fs(2)])], {"cost": 0}),
    "213": ([app("burn", "enemy_burn")], {"drop_kw": ["vanish"]}),
    "214": ([op("recall_top"), draw(1)], {"cost": 0}),
    "215": ([blk(4), app("frail", 1)], {"effects": [blk(5), app("frail", 1)]}),
    "216": ([app("weak", 1), app("stun", 1, cond="overflow:3")], {"cost": 0}),
    "217": ([fs(3), draw(1)], {"drop_kw": ["vanish"]}),
    "218": ([dmg(3), app("burn", 2)], {"effects": [dmg(4), app("burn", 3)]}),
    "219": ([draw(1, alt=3, cond="overflow:3")], {"effects": [draw(1, alt=3, cond="overflow:2")]}),
    "220": ([blk(2, alt=5, cond="enemy:stun")], {"effects": [blk(3, alt=6, cond="enemy:stun")]}),
    "221": ([dmg(1), fs(1)], {"effects": [dmg(2), fs(1)]}),
    "222": ([power("turn_start", [fs(1)]), mod("burn_bonus", 1)], {"cost": 1}),
    "223": ([dmg("enemy_burn*2"), op("clear_enemy", status="burn")], {"cost": 2}),
    "224": ([draw(99)], {"cost": 1}),
    "225": ([app("weak", 2), app("frail", 2), fs(2)], {"effects": [app("weak", 3), app("frail", 3), fs(2)]}),
    "226": ([power("foresight", [hit(1)])], {"cost": 1}),
    "227": ([mana(1, alt=3, cond="overflow:4")], {"effects": [mana(1, alt=3, cond="overflow:3")]}),
    "228": ([app("stun", 1), app("frail", 3)], {"cost": 2}),
    "229": ([rep(4, [dmg(2), app("burn", 1)])], {"effects": [rep(5, [dmg(2), app("burn", 1)])]}),
    "230": ([mod("intent_preview", 1), power("turn_start", [fs(2)])], {"cost": 1}),
    "231": ([mod("first_card_twice", 1)], {"cost": 2}),
    "232": ([app("stun", 1), dmg("mana*2")], {"cost": 2}),
    "233": ([mod("burn_no_decay", 1)], {"cost": 1}),
    "234": ([draw(3, free=True)], {"effects": [draw(4, free=True)]}),
    # ----- Huffleball
    "301": ([blk(3), gain("mend", 1)], {"effects": [blk(4), gain("mend", 1)]}),
    "302": ([dmg(1), app("poison", 2)], {"effects": [dmg(2), app("poison", 2)]}),
    "303": ([bond(1)], {"effects": [bond(2)]}),
    "304": ([arm(2)], {"effects": [arm(3)]}),
    "305": ([app("poison", 2)], {"effects": [app("poison", 3)]}),
    "306": ([gain("mend", 2), blk(2, cond="together")], {"effects": [gain("mend", 3), blk(2, cond="together")]}),
    "307": ([arm(1), draw(1)], {"effects": [arm(2), draw(1)]}),
    "308": ([app("paralyze", 1), app("poison", 1)], {"effects": [app("paralyze", 1), app("poison", 2)]}),
    "309": ([arm(4)], {"effects": [arm(6)]}),
    "310": ([bond(3)], {"effects": [bond(4)]}),
    "311": ([dmg(2), op("familiar_act", **{"if": "together"})], {"effects": [dmg(3), op("familiar_act", **{"if": "together"})]}),
    "312": ([blk(5), arm(2, cond="together")], {"effects": [blk(6), arm(2, cond="together")]}),
    "313": ([app("poison", 4)], {"effects": [app("poison", 5)]}),
    "314": ([power("turn_start", [gain("mend", 1)])], {"cost": 0}),
    "315": ([op("familiar_cooldown", amount=1), draw(1)], {"effects": [op("familiar_cooldown", amount=2), draw(1)]}),
    "316": ([arm(3), gain("mend", 1)], {"effects": [arm(4), gain("mend", 1)]}),
    "317": ([dmg("enemy_poison/2")], {"cost": 0}),
    "318": ([blk(3, alt=6, cond="together")], {"effects": [blk(4, alt=7, cond="together")]}),
    "319": ([op("cleanse", statuses=["poison", "bleed"]), blk(2)], {"effects": [op("cleanse", statuses=["poison", "bleed"]), blk(3)]}),
    "320": ([app("paralyze", 2)], {"drop_kw": ["vanish"]}),
    "321": ([dmg("armor")], {"cost": 0}),
    "322": ([app("poison", 3), app("paralyze", 1)], {"effects": [app("poison", 4), app("paralyze", 1)]}),
    "323": ([mod("familiar_bonus", 1)], {"cost": 1}),
    "324": ([arm(6)], {"effects": [arm(8)]}),
    "325": ([power("turn_start", [app("poison", 1)])], {"cost": 1}),
    "326": ([bond(3), draw(1)], {"effects": [bond(4), draw(1)]}),
    "327": ([heal(2), gain("mend", 2)], {"effects": [heal(3), gain("mend", 2)]}),
    "328": ([power("enemy_attack", [app("poison", 1)])], {"cost": 0}),
    "329": ([mod("familiar_permanent", 1), bond(99)], {"cost": 2}),
    "330": ([app("poison", "enemy_poison")], {"cost": 1}),
    "331": ([arm(10)], {"effects": [arm(13)]}),
    "332": ([power("familiar_act", [blk(2)])], {"cost": 1}),
    "333": ([dmg(8, alt=12, cond="together")], {"effects": [dmg(10, alt=15, cond="together")]}),
    "334": ([mod("familiar_twice", 1), mod("familiar_permanent", 1), bond(99)], {"cost": 1}),
    # ----- Slytherwyn
    "401": ([dmg(3), app("bleed", 1)], {"effects": [dmg(4), app("bleed", 1)]}),
    "402": ([app("bleed", 2)], {"effects": [app("bleed", 3)]}),
    "403": ([dmg(1), app("bleed", 1, cond="enemy:bleed")], {"effects": [dmg(2), app("bleed", 1, cond="enemy:bleed")]}),
    "404": ([blk(2), app("bleed", 1)], {"effects": [blk(3), app("bleed", 1)]}),
    "405": ([mana(2), draw(1)], {"effects": [mana(2), draw(2)]}),
    "406": ([app("paralyze", 1), draw(1)], {"cost": 0}),
    "407": ([arm(2)], {"effects": [arm(3)]}),
    "408": ([app("bleed", 2)], {"effects": [app("bleed", 3)]}),
    "409": ([app("paralyze", 1), draw(1, cond="enemy:bleed")], {"cost": 0}),
    "410": ([arm(5)], {"effects": [arm(7)]}),
    "411": ([draw(3)], {"hp_cost": 1}),
    "412": ([dmg(3), app("bleed", 2)], {"effects": [dmg(4), app("bleed", 2)]}),
    "413": ([app("cursed", 1), app("weak", 1)], {"effects": [app("cursed", 1), app("weak", 2)]}),
    "414": ([dmg(3), heal("min(enemy_bleed,2)")], {"cost": 1}),
    "415": ([op("cleanse", statuses=["all_negative"]), blk(2)], {"cost": 0}),
    "416": ([dmg(4), app("bleed", 2)], {"effects": [dmg(5), app("bleed", 3)]}),
    "417": ([app("paralyze", 2), app("weak", 1, cond="enemy:bleed")], {"cost": 1}),
    "418": ([blk(4)], {"effects": [blk(5)]}),
    "419": ([app("bleed", "enemy_debuffs")], {"cost": 0}),
    "420": ([app("weak", 1)], {"effects": [app("weak", 2)]}),
    "421": ([gain("power", 1)], {"hp_cost": 1}),
    "422": ([app("cursed", 2)], {"effects": [app("cursed", 3)]}),
    "423": ([power("turn_start", [app("bleed", 1)])], {"cost": 0}),
    "424": ([dmg(8)], {"effects": [dmg(10)]}),
    "425": ([app("paralyze", 2), app("cursed", 1)], {"drop_kw": ["vanish"]}),
    "426": ([power("pay_hp", [blk(2)])], {"cost": 1}),
    "427": ([app("bleed", "enemy_bleed")], {"drop_kw": ["vanish"]}),
    "428": ([op("transform_hand", amount=1, house="slytherwyn")], {"effects": [op("transform_hand", amount=2, house="slytherwyn")]}),
    "429": ([power("bleed_damage", [heal(1)])], {"cost": 2}),
    "430": ([mod("ritual_bleed", 1)], {"cost": 1}),
    "431": ([mana(4), draw(2)], {"hp_cost": 2}),
    "432": ([app("cursed", 3)], {"effects": [app("cursed", 4)]}),
    "433": ([dmg("min(hp_paid/2*3,12)")], {"cost": 2}),
    "434": ([mod("free_cards", 1), power("turn_end", [op("lose_hp", amount=1)])], {"hp_cost": 2}),
}

UP_TEXT = {
    "009": "Deal 2 damage, or 7 if Channeled.",
    "011": "Gain 2 Block at the start of each turn.",
    "034": "Whenever you play your 3rd card in a turn, deal 3 damage.",
    "105": "Your next attack this turn deals +3 damage. Draw 1 card.",
    "113": "Deal 3 damage. If you already attacked this turn, deal 2 more.",
    "116": "Gain 4 Block. Next turn, your first attack deals +2 damage.",
    "127": "Spend all your mana. Deal 2 damage per mana spent, plus 1 extra hit of 2.",
    "130": "Deal 12 damage. Brave: costs 1 less.",
    "133": "Deal 5 damage. Repeat once for each Power you have.",
    "220": "Gain 3 Block. If the enemy is Stunned, gain 6 instead.",
    "225": "Apply 3 Weak and 3 Frail. Foresight 2.",
    "311": "Deal 3 damage. Together: your familiar acts one extra time.",
    "312": "Gain 6 Block. Together: also gain 2 armor.",
    "318": "Gain 4 Block. Together: gain 7 instead.",
    "319": "Remove all Poison and Bleed from yourself. Gain 3 Block.",
    "333": "Deal 10 damage. Together: deal 15 instead.",
    "112": "Deal 5 damage. If the enemy is Exposed, deal 7 instead.",
    "106": "Deal 3 damage. Brave: deal 5 instead.",
    "108": "Gain 3 Block. Brave: gain 6 instead.",
    "120": "Gain 4 armor. Brave: gain 6 instead.",
    "015": "Deal 3 damage. First Cast: deal 4 instead.",
    "025": "Deal 1 damage. Overflow 3: deal 5 instead.",
    "205": "Deal 3 damage. Overflow 2: deal 5 instead.",
    "028": "Gain 3 Block. First Cast: gain 2 more.",
    "017": "Discard 1 card, then draw 2 cards.",
    "019": "Gain 4 Block.",
    "036": "The next time you would drop to 0 HP this fight, heal to 6 HP instead.",
    "122": "Deal 3 damage for each Fury this turn.",
}
SHORT_PREFIX = ("Costs", "Loses", "Ritual", "Overflow", "Goes down", "Hits", "Transform", "Heal to", "+")


def upgrade_text(cid, base, up):
    if cid in UP_TEXT:
        return UP_TEXT[cid]
    if up.startswith(SHORT_PREFIX):
        return base + " (" + up.rstrip(".") + ")"
    return up


# Cost changes decided after the workbook was written (cid -> mana cost).
# Study costs 1 (2026-12-01): at 0 it looped forever with Feather Shield.
COST_OVERRIDES = {"003": 1}

# Card extras: on_draw ops, cost modifiers, x cost
EXTRA = {
    "039": {"on_draw": [mana(-1)]},
    "127": {"x_cost": True},
    "130": {"cost_mod": {"if": "brave", "amount": -1}},
}

# Hand-picked single words for comic "SFX" lettering on art (shown by Godot over the art)
SFX = {
    "001": "ZAP!", "005": "POP!", "013": "KA-BOOM!", "020": "SPLAT!", "025": "BANG!", "021": "ZZAP!",
    "125": "KRA-KOOM!", "420": "HSSS!", "105": "GO!", "035": "FWOOSH!", "229": "WHOOSH!",
}

STATUS_INFO = {
    "burn": {"name": "Burn", "kind": "debuff", "color": "#ff7a1a"},
    "poison": {"name": "Poison", "kind": "debuff", "color": "#7bd64a"},
    "bleed": {"name": "Bleed", "kind": "debuff", "color": "#d6203c"},
    "cursed": {"name": "Cursed", "kind": "debuff", "color": "#7b2fbf"},
    "weak": {"name": "Weak", "kind": "debuff", "color": "#9aa4b0"},
    "exposed": {"name": "Exposed", "kind": "debuff", "color": "#ffcf33"},
    "frail": {"name": "Frail", "kind": "debuff", "color": "#7fb9ff"},
    "stun": {"name": "Stun", "kind": "debuff", "color": "#7fe3ff"},
    "paralyze": {"name": "Paralyze", "kind": "debuff", "color": "#f2e641"},
    "power": {"name": "Power", "kind": "buff", "color": "#ff3b3b"},
    "focus": {"name": "Focus", "kind": "buff", "color": "#3b8bff"},
    "mend": {"name": "Mend", "kind": "buff", "color": "#4be08a"},
}
EXTRA_STATUS = {
    "fury": {"name": "Fury", "kind": "buff", "color": "#ff9a1f", "text": "Each Fury adds +1 damage to your attacks this turn. Resets at end of turn."},
    "armor": {"name": "Armor", "kind": "buff", "color": "#b0b8c4", "text": "Absorbs damage after Block. Armor stays between turns."},
    "block": {"name": "Block", "kind": "buff", "color": "#66c2ff", "text": "Absorbs damage. Removed at the start of your turn."},
    "thorns": {"name": "Mirror", "kind": "buff", "color": "#e0e0ff", "text": "If you are hit before your next turn, deal this much damage back once."},
    "next_attack": {"name": "Rally", "kind": "buff", "color": "#ffd23b", "text": "Your next attack this turn deals this much extra damage."},
    "next_turn_attack": {"name": "Dueling Stance", "kind": "buff", "color": "#ffd23b", "text": "Next turn, your first attack deals this much extra damage."},
    "double_damage": {"name": "Wrath", "kind": "buff", "color": "#ff2244", "text": "Your attacks deal double damage this turn."},
    "phoenix": {"name": "Phoenix", "kind": "buff", "color": "#ff8a00", "text": "The next time you would drop to 0 HP this fight, heal to this much HP instead."},
    "web": {"name": "Web", "kind": "debuff", "color": "#dddddd", "text": "Max hand size is lower by this much until your next turn ends."},
}


def main(path):
    lines = doc_lines(path)
    rows = [c for k, c in lines if k == "row"]

    # ------------------------------------------------ statuses
    statuses = {}
    for c in rows:
        if len(c) == 3:
            key = clean(c[0]).lower()
            if key in STATUS_INFO:
                d = dict(STATUS_INFO[key])
                d["text"] = clean(c[1])
                d["houses"] = clean(c[2])
                statuses[key] = d
    for k, v in EXTRA_STATUS.items():
        statuses[k] = v
    statuses["stun"]["text"] += " Max 1 at a time."
    statuses["paralyze"]["text"] = "25% chance per stack to skip its action (max 2 stacks). Loses 1 stack each time it is checked."

    # ------------------------------------------------ keywords
    keywords = {}
    kw_names = ["Vanish", "Ready", "Fleeting", "Echo", "Channel", "Fury", "Foresight X", "Bond X", "Ritual X", "Jinx",
                "First Cast", "Overflow X", "Brave", "Together", "Unstable"]
    for c in rows:
        if len(c) == 2 and clean(c[0]) in kw_names:
            k = clean(c[0]).replace(" X", "").lower().replace(" ", "_")
            if k not in keywords:
                keywords[k] = {"name": clean(c[0]).replace(" X", ""), "text": clean(c[1])}

    # ------------------------------------------------ cards
    cards = []
    house_map = {"Neutral": "neutral", "Griffindale": "griffindale", "Ravencrest": "ravencrest",
                 "Huffleball": "huffleball", "Slytherwyn": "slytherwyn"}
    for c in rows:
        if len(c) == 10 and re.fullmatch(r"\d{3}", c[0].strip()):
            cid = c[0].strip()
            name, house, ctype, rarity, cost, eff, up, kws, art = [clean(x) for x in c[1:]]
            kwlist = []
            ritual = 0
            overflow = 0
            for k in [k.strip() for k in kws.split(",") if k.strip() and k.strip() != "-"]:
                m = re.match(r"(Ritual|Overflow|Foresight|Bond)\s*(\d+)?", k)
                if m:
                    base = m.group(1).lower()
                    if base == "ritual":
                        ritual = int(m.group(2) or 1)
                    if base == "overflow":
                        overflow = int(m.group(2) or 0)
                    kwlist.append(base)
                else:
                    kwlist.append(k.lower().replace(" ", "_"))
            # keywords mentioned in effect text but not in the keyword column
            for k in ["Fury", "Echo", "Vanish", "Brave", "Together", "Foresight", "Bond", "First Cast", "Channel"]:
                kk = k.lower().replace(" ", "_")
                if re.search(r"\b" + k + r"\b", eff) and kk not in kwlist:
                    kwlist.append(kk)
            hp_cost = 0
            mana_cost = 0
            if "HP" in cost:
                hp_cost = int(re.sub(r"\D", "", cost))
            elif cost in ("X",):
                mana_cost = 0
            elif cost in ("-", ""):
                mana_cost = -1
            else:
                mana_cost = int(cost)
            mana_cost = COST_OVERRIDES.get(cid, mana_cost)
            ctype_l = ctype.lower()
            eff_ops, upg = M[cid]
            card = {
                "id": cid, "name": name, "house": house_map[house], "type": ctype_l, "rarity": rarity.lower(),
                "cost": mana_cost, "hp_cost": hp_cost, "text": eff, "keywords": kwlist, "effects": eff_ops,
                "art": "res://assets/art/cards/%s.svg" % cid, "art_note": art,
            }
            if overflow:
                card["overflow"] = overflow
            if ctype_l == "jinx":
                card["keywords"] = ["jinx"]
                card["upgrade"] = None
            else:
                u = {"text": upgrade_text(cid, eff, up)}
                u.update(upg)
                if "add_kw" not in u and "drop_kw" not in u and "Loses Vanish" in up:
                    u["drop_kw"] = ["vanish"]
                card["upgrade"] = u
            card.update(EXTRA.get(cid, {}))
            if cid in SFX:
                card["sfx"] = SFX[cid]
            # Ward cards benefit from Focus; Spell with a damage op count as attacks
            cards.append(card)
    assert len(cards) == 178, len(cards)

    # ------------------------------------------------ relics
    relic_mech = {
        "Chipped Teacup": [power("fight_start", [blk(2)])],
        "Spare Quill": [mod("first_zero_draw", 1)],
        "Ember Charm": [mod("extra_burn", 1)],
        "Badger Pin": [mod("familiar_cooldown", -1)],
        "Pocket Hourglass": [mod("max_hand", 1)],
        "Fang Bracelet": [mod("ritual_discount", 1)],
        "Roaring Medal": [mod("fury_block", 1)],
        "Cracked Crystal Ball": [mod("intent_preview", 1)],
        "Lucky Acorn": [power("fight_start", [arm(2)])],
        "Inkwell of Plenty": [mod("reshuffle_draw", 1)],
        "Woolly Scarf": [op("max_hp", amount=2)],
        "Bent Spoon": [mod("first_spell_bonus", 2)],
        "Gold Button": [mod("gold_bonus", 5)],
        "Toad Charm": [power("potion", [blk(2)])],
        "Soft Slippers": [mod("rest_heal", 2)],
        "Chalk Stub": [power("turn_start", [mana(1)], turn=2)],
        "Sugar Quill": [op("upgrade_random", amount=2)],
        "Sealing Wax": [mod("first_jinx_vanish", 1)],
        "Brass Compass": [mod("show_event_pool", 1)],
        "Old Library Card": [mod("elite_reward_choices", 1)],
        "Sun Medallion": [mod("first_attack_turn_bonus", 1)],
        "Owl Feather Pen": [power("foresight", [blk(1)])],
        "Honey Jar": [power("familiar_summon", [gain("mend", 2)])],
        "Toxic Thimble": [mod("extra_poison", 1)],
        "Snakeskin Pouch": [mod("extra_bleed", 1)],
        "Mana Pebble": [power("turn_start", [mana(1)], every=3)],
        "Mirror Shard": [power("lose_hp", [blk(4)], once=True)],
        "Gargoyle Bookend": [mod("extra_armor", 1)],
        "Potion Belt": [mod("potion_slots", 1)],
        "Echo Bell": [mod("first_echo_free", 1)],
        "Stained Glass Shard": [power("fight_start", [app("weak", 1), app("exposed", 1)])],
        "Ever-Full Inkwell": [mod("low_hand_draw", 1)],
        "Lion's Banner": [power("fight_start", [gain("power", 1)])],
        "Clockwork Owl": [mod("overflow_bonus", 1)],
        "Mother Oak Acorn": [power("fight_start", [bond(2)])],
        "Serpent Eye": [power("fight_start", [app("cursed", 1)])],
        "Founder's Hourglass": [mod("extra_mana", 1)],
        "Phoenix Egg": [mod("phoenix_egg", 1)],
        "Prism of Four Houses": [mod("growth_discount", 1)],
        "Endless Scroll": [power("card_played", [draw(1), mana(1)], count=4)],
        "Griffin Plume": [mod("fury_no_reset", 1)],
        "Star Chart": [power("fight_start", [fs(3)])],
        "Burrow Stone": [power("fight_start", [arm(3)])],
        "Serpent Fang": [power("pay_hp", [app("bleed", 1)])],
        "Lucky Charm": [mod("gold_bonus", 5)],
        "Wing-dust Pouch": [mod("first_spell_discount", 1)],
        "Lucky Horseshoe": [mod("first_reward_rare", 1)],
        "Heirloom Ring": [mod("first_card_free", 1)],
    }
    relics = []
    in_relics = False
    for c in rows:
        if len(c) == 5 and clean(c[0]) == "Name" and clean(c[1]) == "Rarity" and clean(c[2]) == "Source":
            in_relics = True
            continue
        if in_relics:
            if len(c) != 5:
                in_relics = False
                continue
            name, rarity, source, eff, link = [clean(x) for x in c]
            eff = re.sub(r"\s*\(from Section \d\)", "", eff)
            rid = re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")
            pool = "elite" if source == "Elite" else "boss" if source == "Boss" else rarity.lower()
            relics.append({
                "id": rid, "name": name, "rarity": rarity.lower(), "source": source, "pool": pool,
                "text": eff, "link": link.lower().replace(" ", "_"), "effects": relic_mech[name],
                "art": "res://assets/art/relics/%s.svg" % rid,
            })
    assert len(relics) == 48, len(relics)

    # ------------------------------------------------ wands
    wand_mech = {
        "Willow Wand": [power("fight_start", [mana(1)])],
        "Oak Wand": [mod("first_attack_fight_bonus", 2)],
        "Ash Wand": [power("turn_start", [fs(1)])],
        "Hazel Wand": [mod("heal_after_fight", 1)],
        "Ebony Wand": [mod("first_ritual_free", 1)],
        "Birch Wand": [mod("potion_mult", 50)],
        "Holly Wand": [power("fight_start", [blk(3)])],
        "Rowan Wand": [mod("brave_attack", 1)],
        "Sunwood Wand": [mod("first_attack_turn_bonus", 1)],
        "Glass Wand": [mod("unspent_mana_block", 1)],
        "Moonstone Wand": [mod("moonstone", 1)],
        "Cedar Wand": [mod("familiar_cost", -1)],
        "Cherry Wand": [power("fight_start", [gain("mend", 2)])],
        "Vine Wand": [power("fight_start", [app("poison", 2)])],
        "Yew Wand": [power("fight_start", [app("bleed", 1)])],
        "Blackthorn Wand": [power("pay_hp", [hit(1)])],
        "Elm Wand": [mod("first_ward_double", 1)],
        "Maple Wand": [mod("shop_discount", 20)],
        "Pine Wand": [mod("extra_start_card", 1)],
        "Driftwood Wand": [power("turn_start", [draw(1)], every=3)],
    }
    wands = []
    in_w = False
    for c in rows:
        if len(c) == 4 and clean(c[0]) == "Name" and clean(c[1]) == "Look" and clean(c[2]) == "Effect":
            in_w = True
            continue
        if in_w:
            if len(c) != 4 or clean(c[0]) not in wand_mech:
                in_w = False
                continue
            name, look, eff, best = [clean(x) for x in c]
            wid = re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")
            wands.append({"id": wid, "name": name, "look": look, "text": eff, "best_with": best,
                          "effects": wand_mech[name], "art": "res://assets/art/wands/%s.svg" % wid})
    assert len(wands) == 20, len(wands)

    # ------------------------------------------------ potions
    pot_mech = {
        "Healing Draught": [heal(3), op("cleanse", statuses=["poison"])],
        "Firebomb Flask": [hit(5)],
        "Frost Phial": [app("stun", 1)],
        "Stoneskin Tonic": [blk(4)],
        "Mana Fizz": [mana(2)],
        "Lucky Brew": [draw(2), mana(1)],
    }
    potions = []
    for c in rows:
        if len(c) == 4 and clean(c[0]) in pot_mech:
            name, look, eff, rarity = [clean(x) for x in c]
            pid = re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")
            potions.append({"id": pid, "name": name, "look": look, "text": eff, "rarity": rarity.lower(),
                            "effects": pot_mech[name], "art": "res://assets/art/potions/%s.svg" % pid})

    # ------------------------------------------------ familiars
    fam_mech = {
        "Griffin Chick": ([hit(2)], [hit(3), gain("fury", 1)]),
        "Star Raven": ([fs(2), app("weak", 1)], [fs(3), app("weak", 1), app("frail", 1)]),
        "Badger Pup": ([blk(4), gain("mend", 1)], [blk(6), gain("mend", 2), app("weak", 1)]),
        "Ribbon Snake": ([app("bleed", 2)], [app("bleed", 3), app("paralyze", 1)]),
        "Teacup Dragon": ([app("burn", 2)], [app("burn", 3)]),
        "Lantern Moth": ([heal(1)], [heal(2), draw(1)]),
        "Ember Fox Kit": ([hit(1), app("exposed", 1)], [hit(2), app("exposed", 2)]),
        "Ink Owlet": ([draw(1)], [draw(1), fs(2)]),
        "Prickle Hedgehog": ([arm(2)], [arm(3), app("poison", 1)]),
        "Glowcap Sprite": ([gain("mend", 1)], [gain("mend", 2), blk(2)]),
        "Mist Toad": ([app("poison", 1), app("weak", 1)], [app("poison", 2), app("weak", 1), app("paralyze", 1)]),
        "Shadow Cat": ([blk(2, cond="enemy:bleed"), app("bleed", 1)], [blk(3, cond="enemy:bleed"), app("bleed", 2)]),
        "Pebble Golem": ([blk(3)], [blk(4), arm(1)]),
        "Mana Wisp": ([mana(1)], [mana(1), draw(1)]),
    }
    familiars = []
    for c in rows:
        if len(c) == 5 and clean(c[0]) in fam_mech:
            name, look, eff, evo, best = [clean(x) for x in c]
            fid = re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")
            b, e = fam_mech[name]
            familiars.append({"id": fid, "name": name, "look": look, "text": eff, "evolved_text": evo,
                              "best_with": best, "effects": b, "evolved_effects": e,
                              "art": "res://assets/art/familiars/%s.svg" % fid})
    assert len(familiars) == 14, len(familiars)

    def dump(name, obj):
        with open(os.path.join(OUT, name), "w") as f:
            json.dump(obj, f, indent=1, ensure_ascii=False)
            f.write("\n")

    dump("cards.json", cards)
    dump("relics.json", relics)
    dump("wands.json", wands)
    dump("potions.json", potions)
    dump("familiars.json", familiars)
    dump("statuses.json", statuses)
    dump("keywords.json", keywords)
    print("cards", len(cards), "relics", len(relics), "wands", len(wands), "potions", len(potions),
          "familiars", len(familiars), "statuses", len(statuses), "keywords", len(keywords))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "design.docx")
