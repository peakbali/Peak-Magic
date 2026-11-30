#!/usr/bin/env python3
"""Generates all placeholder comic-style SVG art for Peak Magic.

    python3 tools/art/gen_art.py

Writes into assets/art/. Every file is referenced by path from data/*.json
("art" fields), so replacing art = drop a new PNG/SVG in and change the path
(or overwrite the SVG with the same name).
Seeded, so re-running gives the same images.
"""
import json
import math
import os
import random
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import motifs as M  # noqa: E402
from kit import (INK, SW, Doc, burst_pts, circle, ellipse, g, halftone, line, pal, panel_bg, path, poly, rect,  # noqa: E402
                 shade, sparkle, speedlines, splatter, star_pts, sunburst)

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ART = os.path.join(ROOT, "assets", "art")
DATA = os.path.join(ROOT, "data")

HOUSE = {
    "neutral": ("#6b3fa0", "#ffcf33"),
    "griffindale": ("#c8102e", "#ffc72c"),
    "ravencrest": ("#1d3c8f", "#8fb8ff"),
    "huffleball": ("#e0a800", "#2a2a2a"),
    "slytherwyn": ("#1a7a3c", "#c0c8d0"),
}
RARITY = {"common": "#9aa0a8", "uncommon": "#3fbf5f", "rare": "#2f7de1", "legendary": "#f2b01e",
          "mythic": "#a4161a", "house": "#c06cf0", "origin": "#ff8fb1"}


def save(rel, doc):
    p = os.path.join(ART, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w") as f:
        f.write(doc.svg())


def load(name):
    with open(os.path.join(DATA, name)) as f:
        return json.load(f)


# ---------------------------------------------------------------- keyword -> motif
KEYMAP = [
    (r"bubble wrap|soap-bubble|bubble", "bubble"),
    (r"chalk", "chalk"),
    (r"mirror", "mirror"),
    (r"ice wall|ice cage|block of ice|frozen|glacial|snowflake|frost|icy|everything frozen", "ice_block"),
    (r"tea ?cup|teacup", "cup"),
    (r"dice", "dice"),
    (r"firework", "firework"),
    (r"comet|shooting stars", "comet"),
    (r"telescope", "telescope"),
    (r"pillow", "pillows"),
    (r"stack of books|textbooks|tower of scrolls|pile of books|surrounded by flying flashcards", "books"),
    (r"chained book|catalogue|black catalogue", "chain_book"),
    (r"quill", "quill"),
    (r"feather|wings folding", "feather"),
    (r"web", "web"),
    (r"ink|splat", "ink_splat"),
    (r"dust ball|dust", "dust_bunny"),
    (r"letter", "letter"),
    (r"jam|honey", "jar"),
    (r"cookie|snack|sandwich|biscuit|bones", "cookie"),
    (r"whistle|bell", "bell"),
    (r"banner|flag", "banner"),
    (r"hourglass", "hourglass"),
    (r"spiral|runes", "spiral"),
    (r"crown|throne", "crown"),
    (r"chess", "chess"),
    (r"coins", "coin"),
    (r"handshake|open hand|hand with|cupped hands|hands", "hand"),
    (r"eye|eyes|gaze|glare|keyhole", "eye"),
    (r"mushroom|spore", "mushroom"),
    (r"thorn|bramble|nettle|vine|petal|hedge|garden|pollen|flower|moss|plant|wilting", "thorns"),
    (r"snake|serpent|fang|scale|coil|tongue|skin", "snake"),
    (r"claw|talon", "claws"),
    (r"griffin", "griffin"),
    (r"raven", "raven"),
    (r"badger|den|burrow|sett", "badger"),
    (r"owl", "owl"),
    (r"familiar|animals|pack|fur", "paw"),
    (r"moon", "moon"),
    (r"sun", "sun"),
    (r"star", "star"),
    (r"flame|fire|candle|ember|flare|burning|blaze|mane", "flame"),
    (r"bolt|zap|zig-zag|lightning|spark|dart", "bolt"),
    (r"explosion|kra-koom|boom|bang|flash|burst|impact|roar|shout|shockwave|cheering|singing", "explosion"),
    (r"heart", "heart"),
    (r"shield|guard|armor|plate|wall|aegis|fort", "shield"),
    (r"book|library|tome|notes|notebook|ledger|scroll|homework|riddle", "book"),
    (r"card", "card_m"),
    (r"wand|lunge|strike|swing|sword", "wand_m"),
    (r"charge|slam|smash|fist|punch|stomp|bonk", "fist"),
    (r"blood|cut|bleed|wound|green burst|drip|cracks", "drop"),
    (r"cloud|mist|haze|smoke|shadow", "cloud"),
    (r"pebble|stone|statue", "pebble"),
    (r"crystal|glass", "crystal_ball"),
    (r"chain", "chain_book"),
    (r"egg", "egg"),
    (r"hug|forehead|lap|thread|back to back|together", "heart"),
    (r"running|dash|leap|jump|dive|sky", "feather"),
]
TYPE_FALLBACK = {"spell": "star", "ward": "shield", "growth": "sprout", "jinx": "dust_bunny"}


def pick_motifs(text):
    t = text.lower()
    found = []
    for pat, m in KEYMAP:
        if re.search(pat, t) and m not in found:
            found.append(m)
    return found


def card_art(c):
    rnd = random.Random("card" + c["id"])
    W, H = 300, 204
    d = Doc(W, H)
    house = c["house"]
    c1, c2 = HOUSE[house]
    if c["type"] == "jinx":
        c1, c2 = "#4a4a55", "#9a9aa5"
    if c["rarity"] == "mythic":
        c1, c2 = "#2a0008", "#a4161a"
    bg, cx, cy = panel_bg(d, W, H, shade(c1, 0.15), shade(c1, -0.35), rnd)
    d.add(bg)
    text = c["name"] + " " + c.get("art_note", "")
    ms = pick_motifs(c.get("art_note", "")) or pick_motifs(c["name"]) or [TYPE_FALLBACK.get(c["type"], "star")]
    main = ms[0]
    if main == "flame" and house == "ravencrest":
        main = "blue_flame"
    eff = json.dumps(c.get("effects", []))
    is_attack = '"damage"' in eff
    P = pal(c1 if house != "huffleball" else "#f2c200")
    if house == "neutral":
        P = pal("#8a5ac8")
    # accent behind
    if is_attack:
        d.add(speedlines(W / 2, H / 2, 26, 70, 220, "#ffffff", 4, rnd, 0.55))
        d.add(M.g_(M.explosion(d, P, rnd), W / 2 + rnd.randint(-20, 20), H / 2, 0.55, rnd.randint(0, 40)).replace("<polygon", '<polygon opacity="0.85"', 1))
    elif c["type"] == "ward":
        d.add('<circle cx="%d" cy="%d" r="95" fill="%s" opacity="0.35"/>' % (W / 2, H / 2, "#bfe8ff"))
    elif c["type"] == "growth":
        d.add(sunburst(W / 2, H / 2, 24, 200, c2, 0.25, rnd.uniform(0, 15)))
    # secondary motif
    if len(ms) > 1:
        sec = ms[1]
        d.add(g(getattr(M, sec)(d, P, rnd), W * rnd.choice([0.2, 0.8]), H * 0.68, rnd.uniform(-20, 20), 0.42))
    # main motif
    rot = rnd.uniform(-14, 14)
    d.add(g(getattr(M, main)(d, P, rnd), W / 2 + rnd.uniform(-12, 12), H / 2 + 4, rot, 0.82))
    # sparkles / splatter
    for i in range(rnd.randint(2, 4)):
        d.add(sparkle(rnd.uniform(20, W - 20), rnd.uniform(15, H - 15), rnd.uniform(6, 12), rnd.choice(["#ffffff", c2, "#ffe14d"]), 2.5))
    if is_attack:
        d.add(splatter(W / 2, H / 2, 10, 120, shade(c2, 0.2), rnd, 0.8))
    if c["type"] == "jinx":
        d.add(line(20, 20, W - 20, H - 20, "#e8343a", 10, 'opacity="0.55"'))
    save("cards/%s.svg" % c["id"], d)


# ---------------------------------------------------------------- relics / wands / potions / familiars
RELIC_MOTIF = {
    "chipped_teacup": "cup", "spare_quill": "quill", "ember_charm": "flame", "badger_pin": "badger",
    "pocket_hourglass": "hourglass", "fang_bracelet": "tooth", "roaring_medal": "medal", "cracked_crystal_ball": "crystal_ball",
    "lucky_acorn": "acorn", "inkwell_of_plenty": "ink_splat", "woolly_scarf": "scarf", "bent_spoon": "spoon",
    "gold_button": "button_m", "toad_charm": "toad", "soft_slippers": "slipper", "chalk_stub": "chalk",
    "sugar_quill": "quill", "sealing_wax": "wax_seal", "brass_compass": "compass", "old_library_card": "card_m",
    "sun_medallion": "sun", "owl_feather_pen": "feather", "honey_jar": "jar", "toxic_thimble": "thimble",
    "snakeskin_pouch": "pouch", "mana_pebble": "pebble", "mirror_shard": "mirror", "gargoyle_bookend": "bookend",
    "potion_belt": "belt", "echo_bell": "bell", "stained_glass_shard": "glass_shard", "ever_full_inkwell": "drop",
    "lion_s_banner": "banner", "clockwork_owl": "gear_owl", "mother_oak_acorn": "acorn", "serpent_eye": "eye",
    "founder_s_hourglass": "hourglass", "phoenix_egg": "egg", "prism_of_four_houses": "prism", "endless_scroll": "scroll",
    "griffin_plume": "feather", "star_chart": "telescope", "burrow_stone": "pebble", "serpent_fang": "tooth",
    "lucky_charm": "clover", "wing_dust_pouch": "pouch", "lucky_horseshoe": "horseshoe", "heirloom_ring": "ring",
}
LINK_COL = {"any": "#8a5ac8", "griffindale": "#c8102e", "ravencrest": "#1d3c8f", "huffleball": "#f2c200",
            "slytherwyn": "#1a7a3c", "muggle": "#d9824f", "pure_blood": "#7b2fbf"}


def badge_bg(d, S, col, ring_col, rnd):
    out = circle(S / 2, S / 2, S * 0.46, d.rad(shade(col, 0.35), shade(col, -0.3), 0.4, 0.35, 0.7), 6)
    out += sunburst(S / 2, S / 2, 16, S * 0.44, "#ffffff", 0.14, rnd.uniform(0, 20))
    out += circle(S / 2, S / 2, S * 0.46, "none", 7, 'stroke="%s"' % ring_col).replace('stroke="%s" ' % INK, "", 1)
    out += circle(S / 2, S / 2, S * 0.49, "none", 4)
    return out


def relic_art(r):
    rnd = random.Random("relic" + r["id"])
    S = 160
    d = Doc(S, S)
    col = LINK_COL.get(r.get("link", "any"), "#8a5ac8")
    d.add(badge_bg(d, S, col, RARITY.get(r["rarity"], "#9aa0a8"), rnd))
    m = RELIC_MOTIF.get(r["id"], "gem")
    P = pal(col)
    if m == "pebble" and r["id"] == "mana_pebble":
        P = pal("#4fa8ff")
    if m == "drop":
        P = pal("#1b1030")
    d.add(g(getattr(M, m)(d, P, rnd), S / 2, S / 2, rnd.uniform(-12, 12), 0.55))
    d.add(sparkle(S * 0.78, S * 0.22, 9, "#ffffff", 2.5))
    save("relics/%s.svg" % r["id"], d)


WOOD = {
    "willow": ("#e8dcb0", "#ffffff"), "oak": ("#8a5a2b", "#ff7a1a"), "ash": ("#b8b0a0", "#bfe8ff"), "hazel": ("#a0703a", "#ffcf33"),
    "ebony": ("#2a2228", "#3fbf5f"), "birch": ("#f4f0e8", "#ffd24d"), "holly": ("#2f4a2a", "#e8343a"), "rowan": ("#7a3a20", "#ff3b3b"),
    "sunwood": ("#e0a800", "#fff1a0"), "glass": ("#d8f0ff", "#ff9ac8"), "moonstone": ("#c8ccd4", "#f7f1c8"), "cedar": ("#9a4a2a", "#7bd64a"),
    "cherry": ("#e88aa8", "#ffd1e6"), "vine": ("#3f9f3f", "#b7f08a"), "yew": ("#3a2a3a", "#8a5ac8"), "blackthorn": ("#1a1a1a", "#c8102e"),
    "elm": ("#9a7a5a", "#8fd3ff"), "maple": ("#d9824f", "#ffb21f"), "pine": ("#4a6a3a", "#b7f08a"), "driftwood": ("#a8a8a0", "#8fd3ff"),
}


def wand_art(w):
    rnd = random.Random("wand" + w["id"])
    S = 160
    d = Doc(S, S)
    key = w["id"].replace("_wand", "")
    wood, core = WOOD.get(key, ("#8a5a2b", "#ffe14d"))
    d.add(badge_bg(d, S, shade(core, -0.45) if key not in ("ebony", "blackthorn", "yew") else "#3a2a55", "#ffcf33", rnd))
    body = M.wand_m(d, {}, rnd, wood, core)
    if key in ("vine", "holly", "blackthorn"):
        body += "".join(circle(-60 + i * 30, 60 - i * 30, 7, core if key != "vine" else "#3fbf5f", 3) for i in range(4))
    if key == "glass":
        body = body.replace(wood, "#d8f0ff")
    d.add(g(body, S / 2, S / 2, rnd.uniform(-8, 8), 0.62))
    save("wands/%s.svg" % w["id"], d)


POTION = {"healing_draught": ("#e8343a", 1), "firebomb_flask": ("#ff7a1a", 2), "frost_phial": ("#8fd3ff", 0),
          "stoneskin_tonic": ("#8a8f99", 0), "mana_fizz": ("#8a3fd0", 2), "lucky_brew": ("#ffcf33", 1)}


def potion_art(p):
    rnd = random.Random("pot" + p["id"])
    S = 160
    d = Doc(S, S)
    col, kind = POTION[p["id"]]
    d.add(circle(S / 2, S / 2, S * 0.44, col, 0, 'opacity="0.25"'))
    d.add(g(M.bottle(d, {}, rnd, col, kind), S / 2, S / 2 + 8, 0, 0.66))
    d.add(sparkle(S * 0.78, S * 0.25, 10))
    if p["id"] == "healing_draught":
        d.add(g(M.heart(d, {}, rnd), S / 2, S / 2 + 30, 0, 0.18))
    save("potions/%s.svg" % p["id"], d)


FAM = {"griffin_chick": "chick", "star_raven": "raven", "badger_pup": "badger", "ribbon_snake": "snake",
       "teacup_dragon": "dragon", "lantern_moth": "moth", "ember_fox_kit": "fox", "ink_owlet": "owl",
       "prickle_hedgehog": "hedgehog", "glowcap_sprite": "sprite_m", "mist_toad": "toad", "shadow_cat": "cat",
       "pebble_golem": "golem", "mana_wisp": "wisp"}


def familiar_art(f):
    rnd = random.Random("fam" + f["id"])
    S = 240
    d = Doc(S, S)
    col = "#8a5ac8"
    for h, hc in [("Griffindale", "#c8102e"), ("Ravencrest", "#1d3c8f"), ("Huffleball", "#e0a800"), ("Slytherwyn", "#1a7a3c")]:
        if f["best_with"].startswith(h):
            col = hc
    bg, cx, cy = panel_bg(d, S, S, shade(col, 0.2), shade(col, -0.4), rnd)
    d.add(bg)
    P = pal("#1a7a3c") if f["id"] == "ribbon_snake" else pal(col)
    d.add(g(getattr(M, FAM[f["id"]])(d, P, rnd), S / 2, S / 2 + 8, rnd.uniform(-6, 6), 0.95))
    if f["id"] == "ribbon_snake":
        d.add(g(M.bell(d, P, rnd), S * 0.32, S * 0.3, 0, 0.0001))
        d.add(poly([(80, 70), (100, 80), (80, 90)], "#c0c8d0", 3) + poly([(120, 70), (100, 80), (120, 90)], "#c0c8d0", 3))
    save("familiars/%s.svg" % f["id"], d)


# ---------------------------------------------------------------- characters
def face(cx, cy, s, mood="angry", eye_col="#ffffff"):
    out = ""
    for sx in (-1, 1):
        out += ellipse(cx + sx * 26 * s, cy, 16 * s, 19 * s, eye_col, 4)
        out += circle(cx + sx * 22 * s, cy + 4 * s, 7 * s, INK, 0)
        out += circle(cx + sx * 20 * s, cy + 1 * s, 2.5 * s, "#ffffff", 0)
        if mood == "angry":
            out += line(cx + sx * 10 * s, cy - 14 * s, cx + sx * 42 * s, cy - 28 * s, INK, 7 * s)
        elif mood == "sad":
            out += line(cx + sx * 10 * s, cy - 28 * s, cx + sx * 40 * s, cy - 18 * s, INK, 6 * s)
        elif mood == "sly":
            out += line(cx + sx * 8 * s, cy - 20 * s, cx + sx * 40 * s, cy - 22 * s, INK, 6 * s)
    if mood == "angry":
        out += path("M%.1f,%.1f C%.1f,%.1f %.1f,%.1f %.1f,%.1f" % (cx - 20 * s, cy + 40 * s, cx - 5 * s, cy + 28 * s, cx + 5 * s, cy + 28 * s, cx + 20 * s, cy + 40 * s), "none", 6 * s)
    elif mood == "sad":
        out += path("M%.1f,%.1f C%.1f,%.1f %.1f,%.1f %.1f,%.1f" % (cx - 18 * s, cy + 42 * s, cx - 5 * s, cy + 30 * s, cx + 5 * s, cy + 30 * s, cx + 18 * s, cy + 42 * s), "none", 5 * s)
    elif mood == "grin":
        out += path("M%.1f,%.1f C%.1f,%.1f %.1f,%.1f %.1f,%.1f Z" % (cx - 32 * s, cy + 25 * s, cx - 20 * s, cy + 60 * s, cx + 20 * s, cy + 60 * s, cx + 32 * s, cy + 25 * s), "#ffffff", 5 * s)
    elif mood == "pucker":
        out += circle(cx, cy + 38 * s, 9 * s, "#a4161a", 4 * s)
    elif mood == "sly":
        out += path("M%.1f,%.1f C%.1f,%.1f %.1f,%.1f %.1f,%.1f" % (cx - 25 * s, cy + 30 * s, cx - 5 * s, cy + 40 * s, cx + 15 * s, cy + 38 * s, cx + 30 * s, cy + 22 * s), "none", 5 * s)
    return out


def fists(cx, cy, s, col):
    return circle(cx - 120 * s, cy, 26 * s, col, SW) + circle(cx + 120 * s, cy, 26 * s, col, SW) + \
        line(cx - 95 * s, cy - 8 * s, cx - 105 * s, cy + 6 * s, INK, 4) + line(cx + 95 * s, cy - 8 * s, cx + 105 * s, cy + 6 * s, INK, 4)


def char_doc():
    d = Doc(512, 512)
    return d


def cel_shape(d, shape, main, dark, angle=-15, cut=0, cx=256, cy=256):
    """Absolute-coordinate cel shading."""
    out = shape(main, 0)
    cid = d.clip(shape("#000", 0))
    a = math.radians(angle)
    y0 = cy + cut
    pts = [(-200, y0 - math.tan(a) * (-200 - cx)), (712, y0 - math.tan(a) * (712 - cx)), (712, 712), (-200, 712)]
    out += '<g clip-path="%s">%s</g>' % (cid, poly(pts, dark, 0))
    out += shape("none", SW + 2)
    return out


def E_grumpy_muffin(d, rnd):
    out = fists(256, 330, 1, "#f2c49b")
    out += path("M150,300 L362,300 L340,470 L172,470 Z", "#4fa8ff", SW + 2)
    for i in range(7):
        out += line(165 + i * 30, 305, 178 + i * 27, 465, INK, 4)
    top = lambda f, sw: path("M130,310 C110,240 150,150 256,140 C362,150 402,240 382,310 C330,330 182,330 130,310 Z", f, sw)
    out += cel_shape(d, top, "#d9a066", "#a8743e", -10, 20, 256, 230)
    for (x, y) in [(190, 200), (300, 180), (250, 250), (330, 260), (175, 280), (220, 160)]:
        out += circle(x, y, 16, "#3a3aa8", 4) + circle(x - 5, y - 5, 4, "#8a8aff", 0)
    out += face(256, 235, 1.1, "angry")
    return out


def E_sour_lemon_tart(d, rnd):
    out = path("M100,330 L412,330 L380,420 L132,420 Z", "#d9963f", SW + 2)
    for i in range(10):
        out += path("M%d,330 C%d,360 %d,390 %d,420" % (110 + i * 30, 115 + i * 30, 120 + i * 28, 138 + i * 27), "none", 3)
    top = lambda f, sw: ellipse(256, 320, 160, 60, f, sw)
    out += cel_shape(d, top, "#ffe14d", "#f2c200", 0, 10, 256, 320)
    out += ellipse(256, 320, 160, 60, "none", SW + 2)
    for i in range(8):
        a = math.radians(i * 45)
        out += line(256, 320, 256 + math.cos(a) * 140, 320 + math.sin(a) * 50, "#fff6a0", 4)
    out += path("M180,240 C200,150 312,150 332,240 C300,250 212,250 180,240 Z", "#fff6dc", SW)
    out += face(256, 300, 1.0, "pucker", "#fffbe0")
    out += line(205, 270, 225, 262, INK, 5) + line(307, 270, 287, 262, INK, 5)
    return out


def E_runaway_roast(d, rnd):
    out = ""
    for sx in (-1, 1):
        out += line(256 + sx * 60, 380, 256 + sx * 80, 470, INK, 18) + line(256 + sx * 60, 380, 256 + sx * 80, 470, "#f2e6d0", 10)
        out += ellipse(256 + sx * 90, 480, 30, 12, "#f2e6d0", SW)
    body = lambda f, sw: path("M110,300 C100,200 180,150 256,150 C350,150 420,210 405,300 C395,370 330,400 256,400 C170,400 115,370 110,300 Z", f, sw)
    out += cel_shape(d, body, "#c9762e", "#8a4a1a", -15, 20, 256, 280)
    for sx in (-1, 1):
        out += path("M%d,230 C%d,170 %d,140 %d,120 C%d,105 %d,115 %d,130 C%d,160 %d,200 %d,250 Z" % (256 + sx * 120, 256 + sx * 160, 256 + sx * 180, 256 + sx * 175, 256 + sx * 195, 256 + sx * 200, 256 + sx * 190, 256 + sx * 185, 256 + sx * 170, 256 + sx * 140), "#c9762e", SW)
        out += circle(256 + sx * 178, 118, 18, "#fff6dc", SW)
    out += ellipse(200, 210, 25, 40, "#ffffff", 0, 'opacity="0.35" transform="rotate(-30 200 210)"')
    out += face(256, 270, 1.0, "angry")
    return out


def E_jelly_wobbler(d, rnd):
    out = ellipse(256, 450, 170, 30, "#ffffff", SW)
    body = lambda f, sw: path("M110,440 C100,330 120,200 170,160 C210,130 300,130 342,160 C392,200 412,330 402,440 Z", f, sw)
    out += cel_shape(d, body, "#5fd04a", "#2f9a2a", -10, 40, 256, 300)
    for i in range(4):
        out += line(150 + i * 70, 180, 140 + i * 72, 430, "#9af08a", 6, 'opacity="0.6"')
    out += ellipse(190, 200, 18, 40, "#ffffff", 0, 'opacity="0.6" transform="rotate(20 190 200)"')
    out += face(256, 300, 1.15, "angry")
    return out


def ghost_body(d, main, dark, x=256):
    body = lambda f, sw: path("M%d,470 C%d,440 %d,440 %d,470 C%d,440 %d,440 %d,470 C%d,440 %d,440 %d,470 C%d,300 %d,120 %d,110 C%d,120 %d,300 %d,470 Z" % (
        x - 140, x - 120, x - 90, x - 70, x - 50, x - 20, x, x + 20, x + 50, x + 70, x + 150, x + 90, x, x - 90, x - 150, x - 140), f, sw)
    return cel_shape(d, body, main, dark, -20, 40, x, 300)


def E_weeping_book_ghost(d, rnd):
    out = ghost_body(d, "#e8f4ff", "#a8c4e0")
    out += face(256, 220, 1.1, "sad")
    for sx in (-1, 1):
        out += circle(256 + sx * 28, 222, 26, "none", 5)
    out += line(282, 222, 230, 222, INK, 0)
    out += line(256 - 2, 222, 256 + 2, 222, INK, 5)
    out += path("M220,250 C215,270 225,280 230,260 Z", "#4fa8ff", 3) + path("M292,250 C287,270 297,280 302,260 Z", "#4fa8ff", 3)
    out += g(M.book(d, pal("#8a3fd0"), rnd), 256, 360, -8, 0.8)
    return out


def E_floating_inkpot(d, rnd):
    out = circle(256, 290, 190, "#7f5fff", 0, 'opacity="0.18"')
    body = lambda f, sw: path("M150,450 C120,380 130,260 200,230 L200,170 L312,170 L312,230 C382,260 392,380 362,450 Z", f, sw)
    out += cel_shape(d, body, "#2a1f50", "#160f30", -15, 20, 256, 330)
    out += rect(185, 130, 142, 44, "#8a5a2b", SW, 8)
    out += path("M300,135 C320,60 360,40 400,30", "none", 8) + path("M300,135 C320,60 360,40 400,30", "none", 4, 'stroke="#ffffff"').replace('stroke="%s" ' % INK, "", 1)
    out += path("M210,230 C180,260 190,300 205,320 C215,290 220,260 230,240 Z", "#5a4a9a", 0, 'opacity="0.7"')
    out += face(256, 330, 1.1, "sly", "#e8e0ff")
    out += path("M330,440 C335,470 345,480 340,500 C330,490 325,470 330,440 Z", "#2a1f50", 3)
    return out


def E_prankster_poltergeist(d, rnd):
    out = ghost_body(d, "#e8fff0", "#a8e0c0")
    out += face(256, 210, 1.1, "grin")
    out += line(220, 186, 242, 196, INK, 6) + line(292, 186, 270, 196, INK, 6)
    cush = lambda f, sw: path("M300,380 C300,320 420,320 420,380 C420,420 300,420 300,380 Z", f, sw)
    out += cush("#ff7ab8", SW) + rect(345, 405, 30, 30, "#ff7ab8", SW, 6)
    out += path("M170,330 C130,320 110,360 140,380", "none", 10)
    return out


def E_thornback_boar(d, rnd):
    out = ""
    for x in (170, 220, 300, 350):
        out += rect(x - 14, 380, 28, 90, "#5a3a2a", SW, 8)
    body = lambda f, sw: path("M90,330 C80,240 170,190 280,195 C380,200 450,260 440,340 C430,400 330,410 260,405 C170,400 100,390 90,330 Z", f, sw)
    out += cel_shape(d, body, "#8a5a3a", "#5a3a2a", -10, 30, 260, 300)
    for i in range(9):
        x = 150 + i * 30
        out += poly([(x - 14, 205 + abs(i - 4) * 3), (x + 14, 205 + abs(i - 4) * 3), (x + 4, 140 + abs(i - 4) * 8)], "#3f9f3f" if i % 2 else "#a4161a", 4)
    out += ellipse(110, 320, 50, 40, "#a8745a", SW)
    out += ellipse(85, 330, 16, 12, "#5a3a2a", 3) + ellipse(118, 332, 6, 8, INK, 0) + ellipse(95, 332, 6, 8, INK, 0)
    out += path("M80,350 C60,330 55,300 70,280", "#ffffff", 4) + path("M140,355 C150,330 150,310 140,290", "#ffffff", 4)
    out += circle(160, 280, 13, "#ffe14d", 4) + circle(162, 282, 5, INK, 0) + line(140, 262, 180, 270, INK, 7)
    return out


def E_whisper_moth_swarm(d, rnd):
    out = circle(256, 260, 200, "#e0e8ff", 0, 'opacity="0.18"')
    for (x, y, s, r) in [(256, 250, 1.4, 0), (150, 180, 0.8, -20), (360, 170, 0.8, 25), (140, 340, 0.7, -10), (370, 340, 0.75, 15), (256, 400, 0.6, 5), (260, 110, 0.6, -5)]:
        out += g(M.moth(d, {}, rnd), x, y, r, s)
    out += face(256, 255, 0.5, "angry")
    return out


def E_mossy_grumblestump(d, rnd):
    out = ""
    for sx in (-1, 1):
        out += path("M%d,440 C%d,460 %d,480 %d,490" % (256 + sx * 100, 256 + sx * 140, 256 + sx * 170, 256 + sx * 210), "none", 18)
    body = lambda f, sw: path("M130,470 L150,200 C150,180 362,180 362,200 L382,470 Z", f, sw)
    out += cel_shape(d, body, "#8a5a3a", "#5a3a2a", -10, 20, 256, 330)
    out += ellipse(256, 200, 106, 30, "#d9a066", SW)
    for r in (80, 55, 30):
        out += ellipse(256, 200, r, r * 0.28, "none", 3)
    for (x, y) in [(150, 230), (180, 215), (330, 225), (360, 240), (140, 300)]:
        out += circle(x, y, 22, "#5fae3c", 4)
    out += path("M230,120 L260,190 L300,110", "none", 8)
    out += face(256, 320, 1.1, "angry", "#fff6a0")
    return out


def E_head_chef_golem(d, rnd):
    out = ""
    for sx in (-1, 1):
        out += rect(256 + sx * 70 - 22, 400, 44, 80, "#b86a3a", SW, 8)
    body = lambda f, sw: path("M130,250 L382,250 L360,410 C350,430 162,430 152,410 Z", f, sw)
    out += cel_shape(d, body, "#d9824f", "#9a4a2a", -10, 20, 256, 330)
    out += rect(115, 240, 282, 26, "#b86a3a", SW, 8)
    for sx in (-1, 1):
        out += ellipse(256 + sx * 160, 300, 30, 18, "#b86a3a", SW)
    out += path("M170,240 C140,200 160,140 200,150 C200,110 250,100 270,130 C290,100 350,110 340,160 C380,160 380,220 342,240 Z", "#ffffff", SW)
    out += face(256, 320, 1.0, "angry", "#ffe14d")
    out += path("M390,300 L450,150", "none", 10) + ellipse(455, 140, 25, 18, "#b0b8c4", SW)
    return out


def E_cake_of_many_tiers(d, rnd):
    out = ellipse(256, 470, 190, 25, "#ffffff", SW)
    cols = [("#ff9ac8", "#d96a98"), ("#8fd3ff", "#5a9ac8"), ("#ffe14d", "#d9b02a")]
    for i, (w, y, h) in enumerate([(320, 360, 100), (240, 270, 90), (160, 190, 80)]):
        sh = lambda f, sw, w=w, y=y, h=h: rect(256 - w / 2, y, w, h, f, sw, 14)
        out += cel_shape(d, sh, cols[i][0], cols[i][1], -10, 20, 256, y + h / 2)
        out += path("M%d,%d C%d,%d %d,%d %d,%d C%d,%d %d,%d %d,%d" % (256 - w / 2, y + 10, 256 - w / 4, y + 35, 256, y + 5, 256 + w / 6, y + 30, 256 + w / 3, y + 5, 256 + w / 2 - 10, y + 30, 256 + w / 2, y + 10), "#ffffff", 4)
    out += rect(248, 140, 16, 50, "#ff5fa2", SW, 4) + g(M.flame(d, {}, rnd), 256, 120, 0, 0.22)
    out += face(256, 405, 1.0, "angry")
    for i in range(14):
        out += rect(rnd.uniform(120, 390), rnd.uniform(200, 450), 10, 4, rnd.choice(["#ff5fa2", "#5fd0ff", "#7bd64a"]), 0, 2, 'transform="rotate(%d)"' % 0)
    return out


def E_grey_lady_of_the_stacks(d, rnd):
    out = ""
    for x in (40, 400):
        out += rect(x, 120, 80, 360, "#5a3a2a", SW, 4)
        for y in range(140, 470, 50):
            for k in range(4):
                out += rect(x + 8 + k * 17, y, 14, 40, rnd.choice(["#c8102e", "#1d3c8f", "#1a7a3c", "#e0a800"]), 2, 2)
    body = lambda f, sw: path("M150,480 C160,380 180,260 200,200 C210,150 302,150 312,200 C332,260 352,380 362,480 C320,460 290,490 256,470 C220,490 190,460 150,480 Z", f, sw)
    out += cel_shape(d, body, "#d8dde6", "#9aa4b8", -15, 40, 256, 330)
    out += circle(256, 150, 60, "#e8ecf2", SW)
    out += path("M196,150 C190,250 180,300 170,350 M316,150 C322,250 332,300 342,350", "none", 6)
    out += face(256, 150, 0.8, "sad", "#ffffff")
    return out


def E_animated_armor(d, rnd):
    out = ""
    for sx in (-1, 1):
        out += rect(256 + sx * 55 - 28, 380, 56, 100, "#9aa2ae", SW, 6)
        out += rect(256 + sx * 150 - 25, 230, 50, 140, "#9aa2ae", SW, 10)
        out += circle(256 + sx * 150, 385, 28, "#8a8f99", SW)
    body = lambda f, sw: path("M160,200 L352,200 L330,390 L182,390 Z", f, sw)
    out += cel_shape(d, body, "#b0b8c4", "#7a8290", -10, 30, 256, 300)
    out += path("M256,210 L256,380", "none", 5) + circle(256, 290, 30, "#c8102e", SW)
    out += g(M.armor_helm(d, {}, rnd), 256, 120, 0, 0.85)
    out += ellipse(230, 115, 10, 6, "#ffe14d", 0) + ellipse(282, 115, 10, 6, "#ffe14d", 0)
    out += path("M410,380 L470,120", "none", 12) + poly([(470, 120), (455, 60), (490, 110)], "#d0d6de", SW)
    return out


def E_moonhowl_wolf(d, rnd):
    out = g(M.moon(d, {}, rnd), 400, 110, 0, 0.7)
    body = lambda f, sw: path("M110,470 C90,380 120,300 170,260 L150,160 L200,210 L230,150 L250,230 C330,230 390,300 400,400 L420,470 Z", f, sw)
    out += cel_shape(d, body, "#c8ccd8", "#7a8290", -15, 30, 260, 330)
    out += path("M150,260 C110,265 80,290 75,310 C100,320 140,320 175,300 Z", "#d8dce6", SW)
    out += circle(78, 305, 10, INK, 0)
    out += path("M85,315 L95,330 L105,315 L115,330", "#ffffff", 3)
    out += ellipse(180, 245, 12, 9, "#ffe14d", 4) + circle(182, 246, 4, INK, 0) + line(160, 228, 200, 236, INK, 6)
    for i in range(5):
        out += path("M%d,%d C%d,%d %d,%d %d,%d" % (250 + i * 30, 300, 260 + i * 30, 330, 250 + i * 30, 360, 265 + i * 30, 390), "none", 3)
    return out


def spider(d, rnd, body_col, dark, s=1.0, crown=False):
    out = ""
    for i in range(4):
        for sx in (-1, 1):
            a = -50 + i * 30
            x1, y1 = 256 + sx * 60 * s, 300
            kx = 256 + sx * (150 + i * 10) * s
            ky = 300 + (a - 20) * 1.6 * s
            ex = 256 + sx * (215 + i * 15) * s
            ey = 330 + (i * 45 - 30) * s
            out += path("M%.1f,%.1f L%.1f,%.1f L%.1f,%.1f" % (x1, y1, kx, ky, ex, ey), "none", 20 * s)
            out += path("M%.1f,%.1f L%.1f,%.1f L%.1f,%.1f" % (x1, y1, kx, ky, ex, ey), "none", 11 * s, 'stroke="%s"' % body_col).replace('stroke="%s" ' % INK, "", 1)
    ab = lambda f, sw: ellipse(256, 380, 110 * s, 95 * s, f, sw)
    out += cel_shape(d, ab, body_col, dark, -10, 20, 256, 380)
    out += circle(256, 270, 70 * s, body_col, SW)
    for (x, y, r) in [(230, 260, 13), (282, 260, 13), (210, 240, 8), (302, 240, 8), (245, 235, 6), (267, 235, 6)]:
        out += circle(256 + (x - 256) * s, 270 + (y - 270) * s, r * s, "#ff2a2a", 3)
    out += path("M%.1f,%.1f L%.1f,%.1f M%.1f,%.1f L%.1f,%.1f" % (240, 320, 232, 345, 272, 320, 280, 345), "#ffffff", 6)
    if crown:
        out += g(M.crown(d, {}, rnd), 256, 195, 0, 0.6)
        for i in range(6):
            out += poly([(170 + i * 35, 345), (182 + i * 35, 345), (176 + i * 35, 315)], "#3f9f3f", 3)
    return out


def E_thornqueen_spider(d, rnd):
    return M.g_(M.web(d, {}, rnd), 256, 200, 2.2).replace("#f0f0f0", "#ffffff40") + spider(d, rnd, "#3a2a4a", "#1a1028", 0.85, True)


def E_acro(d, rnd):
    return spider(d, rnd, "#5a3a2a", "#2a1a10", 1.05) + "".join(circle(256 + math.cos(a) * 95, 380 + math.sin(a) * 70, 8, "#d9a066", 2) for a in [0.3, 1.2, 2.2, 3.3, 4.4, 5.4])


def E_bobby(d, rnd):
    out = ""
    for sx in (-1, 1):
        out += line(256 + sx * 35, 390, 256 + sx * 45, 470, INK, 16) + line(256 + sx * 35, 390, 256 + sx * 45, 470, "#b8d4a0", 9)
    out += path("M170,410 L190,280 L322,280 L342,410 C300,430 212,430 170,410 Z", "#e8e0d0", SW)
    for (x, y) in [(220, 330), (290, 370)]:
        out += rect(x, y, 30, 22, "#c8b8a0", 3, 3)
    for sx in (-1, 1):
        out += path("M%d,200 C%d,160 %d,140 %d,120 C%d,170 %d,210 %d,230 Z" % (256 + sx * 70, 256 + sx * 150, 256 + sx * 200, 256 + sx * 230, 256 + sx * 200, 256 + sx * 150, 256 + sx * 80), "#b8d4a0", SW)
    head = lambda f, sw: ellipse(256, 210, 85, 80, f, sw)
    out += cel_shape(d, head, "#b8d4a0", "#88a870", -15, 20, 256, 210)
    for sx in (-1, 1):
        out += ellipse(256 + sx * 32, 200, 26, 30, "#ffffff", 4) + circle(256 + sx * 28, 205, 13, "#3fbf5f", 0) + circle(256 + sx * 28, 205, 6, INK, 0)
    out += path("M248,225 C250,245 262,245 264,225", "none", 4)
    out += path("M230,262 C245,252 267,252 282,262", "none", 5)
    out += path("M120,300 L80,470", "none", 9) + path("M60,460 L100,460 L110,500 L50,500 Z", "#9a9a9a", SW)
    return out


def E_rick(d, rnd):
    out = ""
    for x in (150, 210, 320, 380):
        out += rect(x - 14, 380, 28, 100, "#5a4a6a", SW, 8)
    horse = lambda f, sw: path("M110,330 C100,270 160,250 250,250 C340,250 420,260 430,320 C440,380 380,400 270,400 C170,400 120,390 110,330 Z", f, sw)
    out += cel_shape(d, horse, "#c8ccd8", "#8a90a0", -10, 20, 270, 330)
    out += path("M400,280 C430,220 450,180 470,170 C495,175 500,200 490,215 C470,230 450,260 440,300 Z", "#c8ccd8", SW)
    out += circle(475, 190, 5, INK, 0)
    out += path("M110,300 C70,300 60,350 80,380", "none", 10)
    body = lambda f, sw: path("M210,250 L220,130 L300,130 L310,250 Z", f, sw)
    out += cel_shape(d, body, "#9aa2ae", "#6a707a", -10, 10, 260, 190)
    out += ellipse(260, 125, 45, 12, "#7a8290", SW)
    out += circle(330, 210, 36, "#e8f4ff", SW, 'opacity="0.95"') + face(330, 205, 0.55, "sly", "#ffffff")
    out += path("M260,120 C250,90 270,70 280,60", "none", 3, 'stroke-dasharray="6 6"')
    out += path("M180,180 L60,100", "none", 10) + poly([(60, 100), (40, 80), (75, 92)], "#d0d6de", SW)
    out += circle(256, 256, 230, "#bfe8ff", 0, 'opacity="0.08"')
    return out


def E_cleverdore(d, rnd):
    out = path("M150,480 C160,380 180,280 210,230 L302,230 C332,280 352,380 362,480 Z", "#5a2a8a", SW)
    for i in range(6):
        out += poly(star_pts(180 + i * 30, 300 + (i % 3) * 50, 9, 4), "#ffd24d", 2)
    beard = lambda f, sw: path("M200,200 C190,280 220,380 256,430 C292,380 322,280 312,200 Z", f, sw)
    out += cel_shape(d, beard, "#f0f0f0", "#b8b8c0", -15, 30, 256, 300)
    out += ellipse(256, 175, 60, 55, "#f2c49b", SW)
    for sx in (-1, 1):
        out += circle(256 + sx * 25, 170, 16, "#e8f4ff", 4) + circle(256 + sx * 25, 172, 5, INK, 0)
    out += line(241, 170, 271, 170, INK, 4)
    out += path("M215,155 L240,160 M297,155 L272,160", "#ffffff", 6)
    out += path("M200,140 L256,20 L312,140 Z", "#5a2a8a", SW) + ellipse(256, 140, 80, 18, "#5a2a8a", SW)
    out += poly(star_pts(262, 80, 16, 7), "#ffd24d", 3)
    out += path("M390,480 L420,140", "none", 12) + path("M390,480 L420,140", "none", 6, 'stroke="#8a5a2b"').replace('stroke="%s" ' % INK, "", 1)
    out += circle(422, 130, 22, "#8fd3ff", SW) + sparkle(422, 130, 14)
    return out


def enemy_art(eid, e):
    rnd = random.Random("enemy" + eid)
    d = Doc(512, 512)
    fn = globals().get("E_" + eid)
    d.add(fn(d, rnd))
    save("enemies/%s.svg" % eid, d)


# ---------------------------------------------------------------- heroes
def hero(kind):
    rnd = random.Random("hero" + kind)
    d = Doc(320, 340)
    bg, cx, cy = panel_bg(d, 320, 340, "#4fa8ff" if kind == "muggle" else "#8a3fd0", "#1a1028", rnd)
    d.add(bg)
    robe = "#7a6a5a" if kind == "muggle" else "#3a1a5a"
    d.add(path("M40,340 C50,250 100,220 160,220 C220,220 270,250 280,340 Z", robe, SW))
    if kind == "muggle":
        d.add(rect(70, 270, 40, 34, "#a8946a", 4, 4) + line(76, 276, 104, 298, INK, 2) + rect(200, 290, 36, 30, "#5a7a9a", 4, 4))
        d.add(path("M230,240 L270,330", "none", 10, 'stroke="#c96a3a"').replace('stroke="%s" ' % INK, "", 1))
    else:
        d.add(path("M110,230 L160,300 L210,230", "#ffd24d", 4))
        d.add(circle(160, 280, 16, "#e8343a", 4) + poly(star_pts(110, 300, 14, 6), "#ffd24d", 3))
    d.add(ellipse(160, 150, 68, 76, "#f2c49b", SW))
    if kind == "muggle":
        d.add(path("M92,130 C80,60 140,40 175,55 C210,40 250,80 230,135 C215,100 190,95 170,90 C150,110 120,110 92,130 Z", "#c96a3a", SW))
    else:
        d.add(path("M92,140 C85,70 130,55 160,60 C200,55 240,75 228,140 C220,110 200,90 160,90 C130,90 105,110 92,140 Z", "#f0e0a0", SW))
    d.add(face(160, 150, 0.85, "sly" if kind == "pure_blood" else "grin"))
    d.add(path("M250,250 L300,140", "none", 9) + sparkle(302, 135, 14, "#ffe14d"))
    save("heroes/%s.svg" % kind, d)


# ---------------------------------------------------------------- icons
def icon(name, content, S=96):
    d = Doc(S, S)
    d.add(g(content(d) if callable(content) else content, S / 2, S / 2, 0, S / 200 * 0.95))
    save("icons/%s.svg" % name, d)


def qmark(col="#ffe14d"):
    return path("M-35,-35 C-35,-85 45,-85 45,-35 C45,0 5,0 5,35", "none", 34) + \
        path("M-35,-35 C-35,-85 45,-85 45,-35 C45,0 5,0 5,35", "none", 20, 'stroke="%s"' % col).replace('stroke="%s" ' % INK, "", 1) + circle(5, 75, 16, col, SW)


def crossed_swords():
    r = random.Random(1)
    return M.g_(M.sword(None, {}, r), -20, 0, 0.9, -35) + M.g_(M.sword(None, {}, r), 20, 0, 0.9, 35)


def gen_icons():
    r = random.Random(7)
    blue = {"m": "#2f7de1", "d": "#1d4f9a", "l": "#8fb8ff", "w": "#e8f0ff"}
    icon("hp", lambda d: M.heart(d, {}, r))
    icon("gold", lambda d: M.coin(d, {}, r))
    icon("mana", lambda d: circle(0, 0, 90, d.rad("#bfe8ff", "#2f5fd0", 0.35, 0.3, 0.75), 8) + poly(star_pts(0, 0, 45, 18), "#ffffff", 0, 'opacity="0.35"'))
    icon("deck", lambda d: M.g_(M.card_m(d, pal("#8a5ac8"), r), -18, 8, 1.0, -12) + M.g_(M.card_m(d, pal("#c8102e"), r), 18, -4, 1.0, 10))
    icon("draw_pile", lambda d: M.g_(M.card_m(d, pal("#2f7de1"), r), 0, 0, 1.0, -8) + poly([(-30, 70), (30, 70), (0, 100)], "#3fbf5f", 5))
    icon("discard_pile", lambda d: M.g_(M.card_m(d, pal("#9aa0a8"), r), 0, 0, 1.0, 14) + line(-60, -70, 60, 70, "#e8343a", 12))
    icon("map", lambda d: M.scroll(d, {}, r) + path("M-40,-30 L-10,10 L20,-20 L45,30", "none", 5, 'stroke-dasharray="8 6"') + circle(45, 30, 10, "#e8343a", 3))
    icon("potion_empty", lambda d: M.bottle(d, {}, r, "#55555500"))
    icon("familiar_empty", lambda d: M.paw(d, pal("#6a6a7a"), r))
    icon("type_spell", lambda d: M.star(d, {}, r))
    icon("type_ward", lambda d: M.shield(d, blue, r))
    icon("type_growth", lambda d: M.sprout(d, pal("#3fbf5f"), r))
    icon("type_jinx", lambda d: M.dust_bunny(d, {}, r))
    # statuses
    icon("st_burn", lambda d: M.flame(d, {}, r))
    icon("st_poison", lambda d: M.drop(d, {}, r, "#7bd64a") + M.g_(M.dust_bunny(d, {}, r), 0, 30, 0.0001))
    icon("st_bleed", lambda d: M.drop(d, {}, r, "#d6203c"))
    icon("st_cursed", lambda d: M.spiral(d, {}, r).replace("#8fd3ff", "#b06cff"))
    icon("st_weak", lambda d: M.g_(M.sword(d, {}, r), 0, 0, 1.0, 30) + path("M-50,-20 L50,20", "none", 14) + path("M-50,-20 L50,20", "none", 6, 'stroke="#9aa4b0"').replace('stroke="%s" ' % INK, "", 1))
    icon("st_exposed", lambda d: M.shield(d, pal("#ffcf33"), r) + path("M0,-90 L-15,-30 L15,0 L-10,50 L5,95", "none", 8))
    icon("st_frail", lambda d: M.shield(d, pal("#7fb9ff"), r) + path("M-60,-60 L-10,-10 L-30,20 L40,80", "none", 8))
    icon("st_stun", lambda d: "".join(M.g_(M.star(d, {}, r), math.cos(a) * 55, math.sin(a) * 30, 0.4) for a in (0, 2.1, 4.2)) + ellipse(0, 0, 70, 35, "none", 5))
    icon("st_paralyze", lambda d: M.bolt(d, {}, r))
    icon("st_power", lambda d: M.fist(d, pal("#e8343a"), r))
    icon("st_focus", lambda d: circle(0, 0, 85, "#ffffff", 7) + circle(0, 0, 58, "#2f7de1", 7) + circle(0, 0, 30, "#ffffff", 7) + circle(0, 0, 12, "#e8343a", 0))
    icon("st_mend", lambda d: M.heart(d, {}, r) + rect(-12, -40, 24, 70, "#ffffff", 4, 4) + rect(-35, -17, 70, 24, "#ffffff", 4, 4))
    icon("st_fury", lambda d: M.flame(d, {}, r) + M.g_(M.fist(d, pal("#ff9a1f"), r), 0, 20, 0.45))
    icon("st_armor", lambda d: M.armor_helm(d, {}, r))
    icon("st_block", lambda d: M.shield(d, blue, r))
    icon("st_thorns", lambda d: M.mirror(d, {}, r))
    icon("st_next_attack", lambda d: M.sword(d, {}, r) + poly([(40, -60), (90, -60), (65, -100)], "#3fbf5f", 5))
    icon("st_next_turn_attack", lambda d: M.sword(d, {}, r) + M.g_(M.hourglass(d, {}, r), 55, 40, 0.4))
    icon("st_double_damage", lambda d: M.explosion(d, {}, r) + M.g_(M.sword(d, {}, r), -20, 0, 0.6, -30) + M.g_(M.sword(d, {}, r), 20, 0, 0.6, 30))
    icon("st_phoenix", lambda d: M.feather(d, pal("#ff8a00"), r) + M.g_(M.flame(d, {}, r), 40, 40, 0.4))
    icon("st_web", lambda d: circle(0, 0, 98, "#3a3a4a", 0) + M.web(d, {}, r))
    # intents
    icon("intent_attack", lambda d: M.sword(d, {}, r).replace("#d0d6de", "#ffffff"))
    icon("intent_defend", lambda d: M.shield(d, blue, r))
    icon("intent_debuff", lambda d: M.drop(d, {}, r, "#8a3fd0") + M.g_(M.spiral(d, {}, r), 0, 30, 0.25))
    icon("intent_buff", lambda d: poly([(0, -95), (75, 0), (30, 0), (30, 90), (-30, 90), (-30, 0), (-75, 0)], "#ff3b3b", 7))
    icon("intent_heal", lambda d: circle(0, 0, 85, "#3fbf5f", 7) + rect(-18, -60, 36, 120, "#ffffff", 5, 6) + rect(-60, -18, 120, 36, "#ffffff", 5, 6))
    icon("intent_jinx", lambda d: M.card_m(d, pal("#555555"), r) + M.g_(M.dust_bunny(d, {}, r), 0, 10, 0.5))
    icon("intent_steal", lambda d: M.hand(d, {}, r) + M.g_(circle(0, 0, 40, "#4fa8ff", 6), 50, -60, 0.6))
    icon("intent_magic", lambda d: M.magic_circle(d, pal("#b06cff"), r) + poly(star_pts(0, 0, 40, 16), "#ffd24d", 5))
    # map nodes
    icon("node_combat", lambda d: crossed_swords())
    icon("node_elite", lambda d: M.explosion(d, {}, r) + M.g_(crossed_swords(), 0, 0, 0.8))
    icon("node_event", lambda d: qmark())
    icon("node_forbidden", lambda d: M.chain_book(d, {}, r))
    icon("node_shop", lambda d: M.pouch(d, pal("#c98a0c"), r) + M.g_(M.coin(d, {}, r), 50, 55, 0.4))
    icon("node_rest", lambda d: rect(-70, 50, 140, 20, "#8a5a2b", 5, 6) + M.g_(rect(-70, 50, 140, 20, "#a0703a", 5, 6), 0, 0, 1, 20) + M.g_(M.flame(d, {}, r), 0, -10, 0.7))
    icon("node_lesson", lambda d: M.book(d, pal("#2f7de1"), r) + poly([(-60, -70), (0, -95), (60, -70), (0, -45)], INK, 4))
    icon("node_boss", lambda d: M.crown(d, {}, r))
    icon("missing", lambda d: circle(0, 0, 90, "#ff5fa2", 6) + qmark("#ffffff"), 96)
    save_ui()


def save_ui():
    r = random.Random(11)
    # logo emblem (title text is drawn by Godot on top)
    d = Doc(600, 400)
    d.add(poly(burst_pts(300, 200, 230, 150, 16, r), "#ffcf33", 8))
    d.add(poly(burst_pts(300, 200, 180, 120, 14, r), "#e8343a", 6))
    d.add(circle(300, 200, 110, d.rad("#8fd3ff", "#2f5fd0", 0.4, 0.35, 0.7), 7))
    d.add(g(M.wand_m(d, {}, r, "#8a5a2b", "#ffe14d"), 300, 200, 0, 1.0))
    for i in range(6):
        a = i * math.pi / 3
        d.add(sparkle(300 + math.cos(a) * 250, 200 + math.sin(a) * 160, 16, "#ffffff"))
    save("ui/logo.svg", d)
    # magic ring for Cleverdore, small moth for the swarm
    d = Doc(400, 400)
    d.add(g(M.magic_circle(d, pal("#b06cff"), r), 200, 200, 0, 1.9))
    for i in range(12):
        a = i * math.pi / 6
        d.add(poly(star_pts(200 + math.cos(a) * 150, 200 + math.sin(a) * 150, 12, 5), "#ffd24d", 3))
    save("enemies/magic_ring.svg", d)
    d = Doc(120, 120)
    d.add(g(M.moth(d, {}, r), 60, 60, 0, 0.5))
    save("enemies/moth_small.svg", d)
    # sorting hat
    d = Doc(300, 300)
    d.add(path("M40,250 C60,230 240,230 260,250 C240,275 60,275 40,250 Z", "#7a5a3a", SW))
    d.add(path("M80,245 C90,170 110,110 150,30 C165,70 200,100 190,130 C200,170 215,210 220,245 Z", "#8a6a4a", SW))
    d.add(path("M150,30 C170,20 200,40 210,60", "none", 6))
    d.add(path("M115,180 C130,170 145,170 155,180 M170,175 C180,165 195,165 205,175", "none", 5))
    d.add(path("M120,215 C150,200 180,205 200,215", "none", 6))
    save("ui/sorting_hat.svg", d)


# ---------------------------------------------------------------- backgrounds & events
def bg_scene(name, c1, c2, extra_fn, seed):
    rnd = random.Random(seed)
    W, H = 720, 1280
    d = Doc(W, H)
    d.add(rect(0, 0, W, H, d.lin(c1, c2, 0, 0, 0, 1), 0))
    d.add(sunburst(W / 2, H * 0.38, 22, 1400, "#ffffff", 0.06, rnd.uniform(0, 10)))
    d.add(extra_fn(d, rnd, W, H))
    d.add(halftone(0, 0, W, H, 18, 6, "#000000", 0.22, 0, H))
    save("bg/%s.svg" % name, d)


def bg_hall(d, rnd, W, H):
    out = ""
    for x in range(40, W, 160):
        out += rect(x, 0, 60, H * 0.7, "#5a2a1a", 4)
        out += path("M%d,%d C%d,%d %d,%d %d,%d Z" % (x - 10, H * 0.7, x + 30, H * 0.66, x + 70, H * 0.7, x + 30, H * 0.74), "#5a2a1a", 4)
    for i, x in enumerate(range(110, W, 160)):
        col = ["#c8102e", "#1d3c8f", "#e0a800", "#1a7a3c"][i % 4]
        out += path("M%d,60 L%d,60 L%d,300 L%d,270 L%d,300 Z" % (x, x + 70, x + 70, x + 35, x), col, 4)
    for i in range(14):
        x, y = rnd.uniform(40, W - 40), rnd.uniform(60, H * 0.45)
        out += rect(x - 5, y, 10, 30, "#fff6dc", 3, 2) + M.g_(M.flame(d, {}, rnd), x, y - 12, 0.12)
    out += rect(-20, H * 0.72, W + 40, 60, "#8a4a2a", 5, 6)
    out += rect(-20, H * 0.85, W + 40, 60, "#8a4a2a", 5, 6)
    for x in range(60, W, 130):
        out += M.g_(M.pudding(d, {}, rnd), x, H * 0.71, 0.3)
    return out


def bg_library(d, rnd, W, H):
    out = ""
    for x in range(0, W, 180):
        out += rect(x + 10, 120, 160, H * 0.8, "#2a1a2a", 5, 4)
        for y in range(150, int(H * 0.9), 120):
            out += rect(x + 10, y + 95, 160, 12, "#4a2a3a", 3)
            k = x + 20
            while k < x + 160:
                w = rnd.randint(14, 26)
                out += rect(k, y + rnd.randint(30, 50), w, 95 - rnd.randint(30, 50) + 0, rnd.choice(["#3a2a6a", "#1d3c8f", "#5a1a2a", "#1a4a3a"]), 2, 2)
                k += w + 2
    for i in range(30):
        out += circle(rnd.uniform(0, W), rnd.uniform(0, H), rnd.uniform(2, 5), "#bfe8ff", 0, 'opacity="0.5"')
    return out


def bg_forest(d, rnd, W, H):
    out = g(M.moon(d, {}, rnd), W * 0.75, 200, 0, 1.0)
    for i in range(9):
        x = rnd.uniform(-40, W + 40)
        w = rnd.uniform(60, 120)
        col = rnd.choice(["#1a2a1a", "#2a1a3a", "#1a3a2a"])
        out += path("M%.0f,%.0f C%.0f,%.0f %.0f,%.0f %.0f,%.0f L%.0f,%.0f Z" % (x - w / 2, H, x - w / 3, H * 0.6, x - w / 6, H * 0.3, x, H * 0.05, x + w / 2, H), col, 5)
        for k in range(4):
            yy = H * (0.25 + k * 0.15)
            out += path("M%.0f,%.0f C%.0f,%.0f %.0f,%.0f %.0f,%.0f" % (x, yy, x + 60, yy - 40, x + 100, yy - 30, x + 140 * rnd.choice([-1, 1]), yy - 80), "none", 10, 'stroke="%s"' % col).replace('stroke="%s" ' % INK, "", 1)
    for i in range(20):
        out += circle(rnd.uniform(0, W), rnd.uniform(H * 0.4, H), rnd.uniform(3, 7), "#b7f08a", 0, 'opacity="0.7"')
    return out


def bg_office(d, rnd, W, H):
    out = g(M.magic_circle(d, pal("#ffd24d"), rnd), W / 2, H * 0.36, 0, 3.2)
    for x in (60, W - 60):
        out += rect(x - 40, 0, 80, H, "#3a1a5a", 5)
    out += rect(0, H * 0.78, W, H * 0.22, "#4a2a1a", 5)
    for i in range(20):
        out += poly(star_pts(rnd.uniform(0, W), rnd.uniform(0, H * 0.7), rnd.uniform(6, 14), 4, 5), "#ffd24d", 2)
    return out


def bg_title(d, rnd, W, H):
    out = ""
    out += path("M0,%d L0,%d L80,%d L80,%d L120,%d L120,%d L200,%d L240,%d L240,%d L320,%d L360,%d L400,%d L400,%d L480,%d L480,%d L560,%d L600,%d L640,%d L640,%d L720,%d L720,%d Z" % (
        H, H * 0.62, H * 0.62, H * 0.5, H * 0.5, H * 0.58, H * 0.58, H * 0.42, H * 0.6, H * 0.6, H * 0.36, H * 0.6, H * 0.52, H * 0.52, H * 0.46, H * 0.46, H * 0.4, H * 0.46, H * 0.6, H * 0.6, H), "#1a1028", 6)
    for i in range(30):
        x, y = rnd.uniform(0, W), rnd.uniform(H * 0.5, H * 0.95)
        out += rect(x, y, 10, 16, "#ffcf33", 0, 2, 'opacity="0.8"')
    for i in range(40):
        out += poly(star_pts(rnd.uniform(0, W), rnd.uniform(0, H * 0.45), rnd.uniform(3, 9), 2, 4), "#ffffff", 0)
    return out


def bg_rest(d, rnd, W, H):
    out = rect(W * 0.15, H * 0.35, W * 0.7, H * 0.45, "#6a3a2a", 6, 10) + rect(W * 0.25, H * 0.5, W * 0.5, H * 0.3, "#1a0a0a", 6, 6)
    out += g(M.flame(d, {}, rnd), W / 2, H * 0.68, 0, 1.4)
    out += rect(0, H * 0.8, W, H * 0.2, "#5a3a2a", 5)
    return out


def bg_shop(d, rnd, W, H):
    out = ""
    for y in range(200, int(H * 0.85), 200):
        out += rect(20, y, W - 40, 16, "#8a5a2b", 5, 4)
        for x in range(50, W - 60, 90):
            out += M.g_(M.bottle(d, {}, rnd, rnd.choice(["#e8343a", "#4fa8ff", "#7bd64a", "#ffcf33", "#8a3fd0"]), rnd.randint(0, 2)), x + 20, y - 45, 0.4)
    return out


def bg_lesson(d, rnd, W, H):
    out = rect(60, 160, W - 120, 420, "#1a4a3a", 8, 6) + '<rect x="40" y="140" width="%d" height="460" rx="8" fill="none" stroke="#8a5a2b" stroke-width="10"/>' % (W - 80)
    for i in range(6):
        out += path("M%d,%d C%d,%d %d,%d %d,%d" % (100, 220 + i * 55, 250, 200 + i * 55, 400, 240 + i * 55, 600, 215 + i * 55), "none", 4, 'stroke="#ffffff" opacity="0.6"').replace('stroke="%s" ' % INK, "", 1)
    for x in range(40, W, 170):
        out += rect(x, H * 0.75, 140, 30, "#8a5a2b", 5, 4)
    return out


def bg_sorting(d, rnd, W, H):
    out = poly([(W / 2 - 60, 0), (W / 2 + 60, 0), (W / 2 + 330, H * 0.8), (W / 2 - 330, H * 0.8)], "#fff6a0", 0, 'opacity="0.18"')
    out += ellipse(W / 2, H * 0.8, 330, 60, "#3a2a55", 6)
    for i, col in enumerate(["#c8102e", "#1d3c8f", "#e0a800", "#1a7a3c"]):
        x = 60 + i * 180
        out += path("M%d,40 L%d,40 L%d,320 L%d,290 L%d,320 Z" % (x, x + 110, x + 110, x + 55, x), col, 5)
    return out


EVENT_ART = {
    "pudding": (["pudding"], "#ffb21f"), "armor_dare": (["armor_helm", "fist"], "#3a2a55"),
    "owl_letter": (["owl", "letter"], "#1a3a2a"), "familiar_fair": (["chick", "fox", "toad"], "#3fbf5f"),
    "homework": (["scroll", "feather"], "#8a5ac8"), "portrait": (["portrait_frame"], "#6a3a2a"),
    "staircase": (["staircase"], "#5a4a6a"), "gadget": (["gadget"], "#2f7de1"),
    "library": (["book", "eye"], "#1d3c8f"), "riddle_door": (["door"], "#1d3c8f"),
    "hedgehog": (["hedgehog", "mushroom"], "#e0a800"), "whisper": (["portrait_frame", "snake"], "#1a7a3c"),
    "statue": (["statue"], "#3a5a3a"), "chained_book": (["chain_book"], "#3a0a14"), "vault": (["vault"], "#2a0008"),
}


def event_art(name):
    motifs, col = EVENT_ART[name]
    rnd = random.Random("event" + name)
    W, H = 600, 400
    d = Doc(W, H)
    bg, cx, cy = panel_bg(d, W, H, shade(col, 0.15), shade(col, -0.45), rnd)
    d.add(bg)
    n = len(motifs)
    for i, m in enumerate(motifs):
        x = W / 2 if n == 1 else 130 + i * (340 / (n - 1))
        s = 1.4 if n == 1 else (1.05 if n == 2 else 0.9)
        P = pal("#c8102e" if m == "portrait_frame" else col)
        d.add(g(getattr(M, m)(d, P, rnd), x, H / 2 + 10, rnd.uniform(-8, 8), s))
    for i in range(5):
        d.add(sparkle(rnd.uniform(20, W - 20), rnd.uniform(20, H - 20), rnd.uniform(6, 12), "#ffffff", 2.5))
    save("events/%s.svg" % name, d)


def icon_svg():
    r = random.Random(3)
    d = Doc(128, 128)
    d.add(rect(4, 4, 120, 120, "#6b3fa0", 6, 24))
    d.add(g(M.wand_m(d, {}, r, "#8a5a2b", "#ffe14d"), 64, 64, 0, 0.5))
    with open(os.path.join(ROOT, "icon.svg"), "w") as f:
        f.write(d.svg())


def main():
    cards = load("cards.json")
    for c in cards:
        card_art(c)
    for r in load("relics.json"):
        relic_art(r)
    for w in load("wands.json"):
        wand_art(w)
    for p in load("potions.json"):
        potion_art(p)
    for f in load("familiars.json"):
        familiar_art(f)
    enemies = load("enemies.json")
    for eid, e in enemies.items():
        if eid.startswith("_"):
            continue
        enemy_art(eid, e)
    hero("muggle")
    hero("pure_blood")
    gen_icons()
    bg_scene("act1", "#ffb35a", "#8a3a1a", bg_hall, 1)
    bg_scene("act2", "#2a2a6a", "#0a0a1a", bg_library, 2)
    bg_scene("act3", "#3a5a4a", "#1a0a2a", bg_forest, 3)
    bg_scene("act4", "#6a3a9a", "#1a0a2a", bg_office, 4)
    bg_scene("title", "#3a2a8a", "#ff7a5a", bg_title, 5)
    bg_scene("rest", "#ff9a3b", "#3a1a0a", bg_rest, 6)
    bg_scene("shop", "#c98a4b", "#3a1a0a", bg_shop, 7)
    bg_scene("lesson", "#5a8a6a", "#1a2a1a", bg_lesson, 8)
    bg_scene("sorting", "#3a2a6a", "#0a0a1a", bg_sorting, 9)
    for name in EVENT_ART:
        event_art(name)
    icon_svg()
    print("art done")


if __name__ == "__main__":
    main()
