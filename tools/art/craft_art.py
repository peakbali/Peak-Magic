"""Placeholder icons for the v6 crafting loop: 14 rune stones, 20 materials
(plus the 4 house-colored House Threads) and the Hearth Spirit status icon.

Usage:  python3 tools/art/craft_art.py
Writes SVGs into public/art/runes/ and public/art/materials/.

These are clean stand-ins. Real art replaces them without code changes: save
a PNG with the same name (rune_fire.png, mat_ember_coal.png ...) into
src/art/runes/ or src/art/materials/ and the game uses it instead.
"""
import json
import math
from pathlib import Path

from common import svg, write, lin, rad, grain, blob, INK

ROOT = Path(__file__).resolve().parents[2]
RUNES = {r["id"]: r for r in json.loads((ROOT / "data" / "runes.json").read_text())}

S = 128
C = S / 2


def shade(hex_, k):
    """Lighten (k>0) or darken (k<0) a #rrggbb colour."""
    h = hex_.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
    if k >= 0:
        r, g, b = (int(v + (255 - v) * k) for v in (r, g, b))
    else:
        r, g, b = (int(v * (1 + k)) for v in (r, g, b))
    return f"#{r:02x}{g:02x}{b:02x}"


# ------------------------------------------------------------------ rune glyphs
# Each glyph is drawn in a 0..128 box around the centre, as path data.
def star_pts(cx, cy, r1, r2, n, rot=-math.pi / 2):
    pts = []
    for i in range(n * 2):
        r = r1 if i % 2 == 0 else r2
        a = rot + i * math.pi / n
        pts.append(f"{cx + math.cos(a) * r:.1f},{cy + math.sin(a) * r:.1f}")
    return "M" + " L".join(pts) + " Z"


GLYPH = {
    "fire": "M64,26 C72,42 88,50 86,72 C85,90 74,100 64,100 C52,100 42,90 42,76 C42,64 50,58 52,48 C58,56 58,62 62,66 C66,54 60,40 64,26 Z",
    "water": "M64,26 C74,46 88,60 88,76 C88,90 77,100 64,100 C51,100 40,90 40,76 C40,60 54,46 64,26 Z",
    "earth": "M30,94 L54,48 L64,62 L76,40 L100,94 Z",
    "air": ("M30,52 C50,52 72,52 82,46 C92,40 88,28 78,30 M30,68 C56,68 84,68 94,74 C102,80 98,92 88,90 "
            "M36,84 C50,84 62,84 70,88"),
    "light": None,  # sun, drawn below
    "shadow": "M76,28 C56,30 40,46 40,66 C40,86 56,100 76,100 C62,94 54,80 54,64 C54,48 62,34 76,28 Z",
    "life": "M36,92 C36,56 60,32 94,32 C94,66 72,92 36,92 Z M36,92 L72,56",
    "mind": "M28,64 C40,44 52,38 64,38 C76,38 88,44 100,64 C88,84 76,90 64,90 C52,90 40,84 28,64 Z",
    "courage": "M64,24 L70,32 L70,78 L82,78 L82,86 L70,86 L70,100 L58,100 L58,86 L46,86 L46,78 L58,78 L58,32 Z",
    "wisdom": "M64,40 C54,34 40,32 28,34 L28,90 C40,88 54,90 64,96 C74,90 88,88 100,90 L100,34 C88,32 74,34 64,40 Z M64,40 L64,96",
    "loyalty": "M64,98 C48,84 30,72 30,52 C30,40 39,32 49,32 C56,32 61,36 64,42 C67,36 72,32 79,32 C89,32 98,40 98,52 C98,72 80,84 64,98 Z",
    "ambition": "M28,88 L34,46 L50,64 L64,36 L78,64 L94,46 L100,88 Z",
    "time": "M40,28 L88,28 L88,34 C88,50 70,58 70,64 C70,70 88,78 88,94 L88,100 L40,100 L40,94 C40,78 58,70 58,64 C58,58 40,50 40,34 Z",
    "void": None,  # ring, drawn below
}

STONE = {
    "base": ([(0, "#6c6a72"), (0.6, "#45434c"), (1, "#26242a")], "#2a2830"),
    "house": ([(0, "#8a8296"), (0.55, "#4e4658"), (1, "#24202c")], "#e0b25a"),
    "rare": ([(0, "#3a3446"), (0.5, "#16121e"), (1, "#060408")], "#d8dce6"),
}


def glyph_svg(rid, color):
    light = shade(color, 0.55)
    glow = f'filter="url(#gl)"'
    stroke_only = rid in ("air",)
    if rid == "light":
        rays = "".join(
            f'<line x1="{C + math.cos(a) * 26:.1f}" y1="{C + math.sin(a) * 26:.1f}" x2="{C + math.cos(a) * 38:.1f}" y2="{C + math.sin(a) * 38:.1f}"/>'
            for a in (i * math.pi / 4 for i in range(8))
        )
        core = f'<circle cx="{C}" cy="{C}" r="17"/>'
        g = f'<g stroke-linecap="round">{core}<g stroke-width="7">{rays}</g></g>'
        return (f'<g fill="{color}" stroke="{color}" {glow} opacity="0.9">{g}</g>'
                f'<g fill="{light}" stroke="{light}" stroke-width="5" stroke-linecap="round">{core}<g>{rays}</g></g>')
    if rid == "void":
        return (f'<g {glow}><circle cx="{C}" cy="{C}" r="28" fill="none" stroke="{color}" stroke-width="12"/></g>'
                f'<circle cx="{C}" cy="{C}" r="28" fill="none" stroke="{light}" stroke-width="7"/>'
                f'<circle cx="{C}" cy="{C}" r="8" fill="{light}"/>')
    d = GLYPH[rid]
    if stroke_only:
        return (f'<path d="{d}" fill="none" stroke="{color}" stroke-width="13" stroke-linecap="round" {glow}/>'
                f'<path d="{d}" fill="none" stroke="{light}" stroke-width="7" stroke-linecap="round"/>')
    extra = ""
    if rid == "mind":
        extra = f'<circle cx="64" cy="64" r="11" fill="#1a1020"/><circle cx="67" cy="61" r="4" fill="#fff"/>'
    if rid in ("life", "wisdom"):
        # the vein / spine line is cut into the glyph
        return (f'<path d="{d}" fill="{color}" stroke="{color}" stroke-width="8" stroke-linejoin="round" {glow}/>'
                f'<path d="{d}" fill="{light}" stroke="#1a1020" stroke-width="3.5" stroke-linejoin="round"/>')
    return (f'<path d="{d}" fill="{color}" stroke="{color}" stroke-width="8" stroke-linejoin="round" {glow}/>'
            f'<path d="{d}" fill="{light}" stroke="{shade(color, -0.5)}" stroke-width="2.5" stroke-linejoin="round"/>' + extra)


def rune(rid):
    r = RUNES[rid]
    color = r["color"]
    stone, rim = STONE[r["group"]]
    defs = (rad("bgl", [(0, color, 0.55), (0.55, color, 0.12), (1, "#000", 0)], 0.5, 0.5, 0.5)
            + rad("st", stone, 0.38, 0.3, 0.8)
            + grain("g", 0.22, 1.2, 7)
            + '<filter id="gl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>')
    stone_path = blob(C, C + 2, 46, n=10, jitter=0.05, seed=sum(map(ord, rid)) % 97)
    body = (f'<circle cx="{C}" cy="{C}" r="{C}" fill="url(#bgl)"/>'
            f'<path d="{stone_path}" fill="url(#st)" stroke="{INK}" stroke-width="5" filter="url(#g)"/>')
    if r["group"] != "base":
        body += f'<path d="{blob(C, C + 2, 41, n=10, jitter=0.05, seed=sum(map(ord, rid)) % 97)}" fill="none" stroke="{rim}" stroke-width="3.5" opacity="0.9"/>'
    # carved groove + glow
    body += f'<g transform="translate({C},{C + 1}) scale(0.74) translate({-C},{-C})">{glyph_svg(rid, color)}</g>'
    # top-left highlight
    body += f'<path d="M34,44 C38,32 50,24 62,22" fill="none" stroke="#fff" stroke-width="3" opacity="0.25" stroke-linecap="round"/>'
    return svg(S, S, body, defs)


# ------------------------------------------------------------------ materials
def tile(color):
    return (rad("bgm", [(0, color, 0.45), (0.6, color, 0.08), (1, "#000", 0)], 0.5, 0.5, 0.5)
            + grain("g", 0.18, 1.1, 4))


def outline(d, fill, extra=""):
    return f'<path d="{d}" fill="{fill}" stroke="{INK}" stroke-width="5" stroke-linejoin="round" {extra}/>'


def mat(mid):
    """Simple bold silhouettes, one per material."""
    sh = []
    col = "#999"
    if mid == "ember_coal":
        col = "#ff6a2a"
        sh = [outline(blob(64, 70, 34, 9, 0.18, 4), "url(#f1)"), '<path d="M44,70 L58,62 L66,74 L82,64" fill="none" stroke="#ffd070" stroke-width="5" stroke-linecap="round"/>']
        fills = lin("f1", [(0, "#4a3a36"), (1, "#141010")])
    elif mid == "dragon_pepper":
        col = "#ff3a2a"
        sh = [outline("M56,40 C80,40 92,62 86,82 C80,98 62,102 56,96 C66,86 54,60 56,40 Z", "url(#f1)"),
              outline("M56,42 C52,32 60,24 70,26 C64,30 62,36 62,42 Z", "#3a9a3a"),
              '<path d="M86,40 C92,32 98,34 98,26" fill="none" stroke="#c8c0b8" stroke-width="4" stroke-linecap="round" opacity="0.8"/>']
        fills = lin("f1", [(0, "#ff6a4a"), (1, "#a01010")])
    elif mid == "dew_pearl":
        col = "#3aa8ff"
        sh = [f'<circle cx="64" cy="66" r="32" fill="url(#f1)" stroke="{INK}" stroke-width="5"/>', '<ellipse cx="54" cy="54" rx="10" ry="7" fill="#fff" opacity="0.7"/>']
        fills = rad("f1", [(0, "#d8f2ff"), (0.6, "#5ab4ff"), (1, "#1a4a9a")], 0.4, 0.35, 0.7)
    elif mid == "river_reed":
        col = "#3a8aff"
        sh = [f'<path d="M48,104 C50,70 56,44 66,22 M64,104 C64,76 70,52 84,34 M78,104 C76,84 84,66 98,56" fill="none" stroke="{INK}" stroke-width="12" stroke-linecap="round"/>',
              '<path d="M48,104 C50,70 56,44 66,22 M64,104 C64,76 70,52 84,34 M78,104 C76,84 84,66 98,56" fill="none" stroke="#6ab8ff" stroke-width="6" stroke-linecap="round"/>']
        fills = ""
    elif mid == "iron_ore":
        col = "#a8b0c0"
        sh = [outline("M30,84 L40,48 L66,34 L94,48 L98,82 L70,96 Z", "url(#f1)"), '<circle cx="56" cy="60" r="5" fill="#e8f0ff"/><circle cx="76" cy="72" r="4" fill="#e8f0ff"/><circle cx="62" cy="80" r="3" fill="#e8f0ff"/>']
        fills = lin("f1", [(0, "#7a7e88"), (1, "#2e3038")])
    elif mid == "clay_clump":
        col = "#c8643a"
        sh = [outline(blob(64, 70, 32, 8, 0.2, 9, sy=0.8), "url(#f1)"), '<path d="M48,64 C56,58 70,60 78,66" fill="none" stroke="#f0a070" stroke-width="4" stroke-linecap="round"/>']
        fills = lin("f1", [(0, "#d8784a"), (1, "#7a2e14")])
    elif mid == "breeze_feather":
        col = "#bfe8ff"
        sh = [outline("M40,96 C42,66 60,36 92,26 C88,58 70,86 40,96 Z", "#f4f8ff"), '<path d="M40,96 C56,72 70,52 88,32" fill="none" stroke="#8aa8c0" stroke-width="3.5"/>']
        fills = ""
    elif mid == "cloud_fluff":
        col = "#9fe6ff"
        sh = [outline("M38,86 L38,44 C38,38 42,34 48,34 L80,34 C86,34 90,38 90,44 L90,86 C90,92 86,96 80,96 L48,96 C42,96 38,92 38,86 Z", "#2a4a6a", 'opacity="0.85"'),
              outline(blob(64, 68, 18, 7, 0.25, 3, sx=1.2), "#f4f8ff")]
        fills = ""
    elif mid == "sun_honey":
        col = "#ffc21a"
        sh = [outline("M42,50 L86,50 L90,92 C90,98 86,100 80,100 L48,100 C42,100 38,98 38,92 Z", "url(#f1)"), outline("M44,38 L84,38 L84,50 L44,50 Z", "#8a5a2a")]
        fills = lin("f1", [(0, "#ffe070"), (1, "#e08a10")])
    elif mid == "glow_crystal":
        col = "#ffe86a"
        sh = [outline("M64,22 L86,52 L74,104 L54,104 L42,52 Z", "url(#f1)"), '<path d="M64,22 L64,104 M42,52 L86,52" stroke="#fff8c0" stroke-width="3" opacity="0.7"/>']
        fills = lin("f1", [(0, "#fff8c0"), (1, "#e0a820")])
    elif mid == "night_ink":
        col = "#a070ff"
        sh = [outline("M44,58 C44,50 50,46 56,46 L56,34 L72,34 L72,46 C78,46 84,50 84,58 L84,96 C84,100 80,102 76,102 L52,102 C48,102 44,100 44,96 Z", "#18101e"),
              '<path d="M50,72 L78,72" stroke="#7a4ad0" stroke-width="5"/>']
        fills = ""
    elif mid == "shade_moss":
        col = "#7a6aff"
        sh = [outline(blob(64, 78, 34, 11, 0.2, 5, sy=0.6), "url(#f1)"), '<path d="M44,70 L48,58 M58,64 L60,50 M72,66 L76,52 M84,74 L90,62" stroke="#2a1a3a" stroke-width="4" stroke-linecap="round"/>']
        fills = lin("f1", [(0, "#5a7a4a"), (1, "#1a2a1a")])
    elif mid == "heartwood_sap":
        col = "#ffb02a"
        sh = [outline("M64,26 C74,46 86,60 86,76 C86,90 76,100 64,100 C52,100 42,90 42,76 C42,60 54,46 64,26 Z", "url(#f1)"), '<ellipse cx="56" cy="70" rx="6" ry="9" fill="#fff" opacity="0.55"/>']
        fills = lin("f1", [(0, "#ffd070"), (1, "#c86a10")])
    elif mid == "mandrake_root":
        col = "#62dc6a"
        sh = [outline("M64,46 C82,46 88,62 84,78 C80,92 70,104 64,104 C58,104 48,92 44,78 C40,62 46,46 64,46 Z", "#c8a070"),
              outline("M64,46 C56,32 58,22 50,18 C62,22 64,30 66,40 C70,28 78,22 86,22 C78,30 72,38 66,46 Z", "#3a9a3a"),
              '<circle cx="56" cy="68" r="3.5" fill="#120a07"/><circle cx="72" cy="68" r="3.5" fill="#120a07"/><path d="M56,82 C60,78 68,78 72,82" fill="none" stroke="#120a07" stroke-width="3" stroke-linecap="round"/>']
        fills = ""
    elif mid == "owl_quill":
        col = "#ff7ad9"
        sh = [outline("M36,100 C46,70 64,40 96,24 C90,56 70,82 36,100 Z", "#e8dcc8"), '<path d="M36,100 L28,108" stroke="#120a07" stroke-width="5" stroke-linecap="round"/>',
              '<path d="M38,98 C54,76 72,54 92,30" fill="none" stroke="#8a6a4a" stroke-width="3"/>']
        fills = ""
    elif mid == "dream_dust":
        col = "#ff9ae0"
        sh = [f'<path d="{star(64, 60, 26, 10, 4)}" fill="#ffe0f6" stroke="{INK}" stroke-width="4" stroke-linejoin="round"/>',
              f'<path d="{star(38, 88, 12, 5, 4)}" fill="#ffb0e8" stroke="{INK}" stroke-width="3"/>',
              f'<path d="{star(90, 90, 10, 4, 4)}" fill="#ffb0e8" stroke="{INK}" stroke-width="3"/>']
        fills = ""
    elif mid.startswith("house_thread"):
        house = mid.split("house_thread")[1].strip("_")
        a, b = {"griffindale": ("#c8102e", "#ffc72c"), "ravencrest": ("#1d3c8f", "#e8eefc"),
                "huffleball": ("#f2c200", "#1a1a1a"), "slytherwyn": ("#1a7a3c", "#c0c8d0")}.get(house, ("#a08ad0", "#f0e8ff"))
        col = a
        sh = [outline("M42,30 L86,30 L80,42 L48,42 Z M48,86 L80,86 L86,98 L42,98 Z", "#8a5a2a"),
              f'<rect x="48" y="42" width="32" height="44" fill="{a}" stroke="{INK}" stroke-width="4"/>',
              "".join(f'<path d="M48,{y} L80,{y + 4}" stroke="{b}" stroke-width="3" opacity="0.9"/>' for y in range(48, 84, 8))]
        fills = ""
    elif mid == "hourglass_sand":
        col = "#d8c8ff"
        sh = [outline("M44,28 L84,28 C84,50 68,58 68,64 C68,70 84,78 84,100 L44,100 C44,78 60,70 60,64 C60,58 44,50 44,28 Z", "#3a3448"),
              '<path d="M52,40 L76,40 L64,58 Z" fill="#f0d890"/>']
        fills = ""
    elif mid == "starless_shard":
        col = "#b04aff"
        sh = [outline("M60,22 L86,48 L76,104 L50,90 L40,46 Z", "url(#f1)"), '<path d="M60,22 L62,94" stroke="#5a3a7a" stroke-width="3"/>']
        fills = lin("f1", [(0, "#2a2034"), (1, "#060408")])
    elif mid == "moonsilver":
        col = "#e8ecf4"
        sh = [outline(blob(64, 68, 30, 9, 0.22, 11), "url(#f1)"), '<ellipse cx="54" cy="58" rx="9" ry="6" fill="#fff" opacity="0.8"/>']
        fills = rad("f1", [(0, "#ffffff"), (0.6, "#b8c0d0"), (1, "#5a6070")], 0.4, 0.35, 0.7)
    defs = tile(col) + (fills if isinstance(fills, str) else "")
    body = f'<circle cx="{C}" cy="{C}" r="{C}" fill="url(#bgm)"/><g filter="url(#g)">{"".join(sh)}</g>'
    return svg(S, S, body, defs)


def star(cx, cy, r1, r2, n):
    return star_pts(cx, cy, r1, r2, n)


MATS = ["ember_coal", "dragon_pepper", "dew_pearl", "river_reed", "iron_ore", "clay_clump", "breeze_feather",
        "cloud_fluff", "sun_honey", "glow_crystal", "night_ink", "shade_moss", "heartwood_sap", "mandrake_root",
        "owl_quill", "dream_dust", "house_thread", "hourglass_sand", "starless_shard", "moonsilver"]


def spellbook_icon():
    """Run-bar button: a closed leather spellbook with a glowing rune on the cover."""
    defs = (lin("cv", [(0, "#8a3a2a"), (1, "#3a120c")]) + lin("pg", [(0, "#f4e4c0"), (1, "#c8b088")])
            + '<filter id="gl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>')
    body = (f'<path d="M30,26 L96,20 L100,100 L34,108 Z" fill="url(#pg)" stroke="{INK}" stroke-width="5" stroke-linejoin="round"/>'
            f'<path d="M24,22 L90,16 L94,96 L28,104 Z" fill="url(#cv)" stroke="{INK}" stroke-width="5" stroke-linejoin="round"/>'
            f'<path d="M34,24 L34,102" stroke="#2a0a06" stroke-width="5"/>'
            f'<path d="M30,30 L86,25 M32,96 L89,90" stroke="#e0b25a" stroke-width="3" opacity="0.8"/>'
            f'<g transform="translate(62,60)"><path d="{star_pts(0, 0, 18, 7, 4)}" fill="#ffd060" filter="url(#gl)"/>'
            f'<path d="{star_pts(0, 0, 16, 6, 4)}" fill="#fff4c0" stroke="{INK}" stroke-width="2.5"/></g>')
    return svg(S, S, body, defs)


def bond_icon():
    """Status icon for Bond: a small glowing hearth-spirit flame with eyes."""
    defs = (lin("fl", [(0, "#fff0a0"), (0.5, "#ffc21a"), (1, "#d86a10")])
            + '<filter id="gl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>')
    d = "M64,14 C76,34 98,46 98,74 C98,96 82,112 64,112 C46,112 30,96 30,74 C30,56 42,46 46,30 C54,42 54,50 58,56 C62,42 58,28 64,14 Z"
    body = (f'<path d="{d}" fill="#ffb020" filter="url(#gl)" opacity="0.8"/>'
            f'<path d="{d}" fill="url(#fl)" stroke="{INK}" stroke-width="6" stroke-linejoin="round"/>'
            f'<ellipse cx="54" cy="80" rx="6" ry="8" fill="{INK}"/><ellipse cx="76" cy="80" rx="6" ry="8" fill="{INK}"/>'
            f'<circle cx="56" cy="77" r="2.2" fill="#fff"/><circle cx="78" cy="77" r="2.2" fill="#fff"/>'
            f'<path d="M58,96 C62,100 68,100 72,96" fill="none" stroke="{INK}" stroke-width="3.5" stroke-linecap="round"/>')
    return svg(S, S, body, defs)


def main():
    write("icon_spellbook.svg", spellbook_icon())
    write("icon_bond.svg", bond_icon())
    for rid in RUNES:
        write(f"runes/rune_{rid}.svg", rune(rid))
    for m in MATS:
        write(f"materials/mat_{m}.svg", mat(m))
    for h in ("griffindale", "ravencrest", "huffleball", "slytherwyn"):
        write(f"materials/mat_house_thread_{h}.svg", mat(f"house_thread_{h}"))


if __name__ == "__main__":
    main()
