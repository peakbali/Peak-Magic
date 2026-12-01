"""Map node medallions, the gold coin, the relic glyph and the app icon.

Usage:  python3 tools/art/run_art.py
Writes SVGs into public/art/ (and public/icons/app_icon.svg). Same rule as the
other generators: save real art over a file with the same name to replace it.
"""
import math

from common import svg, write, lin, rad, grain, star, INK, OUT

GOLD = [(0, "#fff0b8"), (0.35, "#e0b25a"), (0.7, "#9a6a28"), (1, "#5a3a14")]

# inner colour of each medallion (top, bottom)
NODE_BG = {
    "fight": ("#6a2a1a", "#1e0a06"),
    "elite": ("#7a1010", "#200404"),
    "event": ("#2a3a7a", "#080c24"),
    "shop": ("#7a5a1a", "#241606"),
    "rest": ("#7a3a10", "#200c04"),
    "boss": ("#5a0a3a", "#14020c"),
    "gather": ("#2a6a3a", "#08200e"),
}


def medallion(kind, glyph, size=128, name=None):
    top, bottom = NODE_BG[kind]
    c = size / 2
    defs = (lin("ring", GOLD) + rad("in", [(0, top), (1, bottom)], 0.5, 0.35, 0.7) + grain("g", 0.16, 1.1, 5))
    b = (f'<circle cx="{c}" cy="{c}" r="{c - 4}" fill="url(#ring)" stroke="{INK}" stroke-width="6"/>'
         f'<circle cx="{c}" cy="{c}" r="{c - 14}" fill="url(#in)" stroke="{INK}" stroke-width="4"/>'
         f'<circle cx="{c}" cy="{c}" r="{c - 18}" fill="none" stroke="#000" stroke-width="5" opacity="0.4"/>'
         f'<g transform="translate({c - 64} {c - 64})">{glyph}</g>')
    write(f"node_{name or kind}.svg", svg(size, size, f'<g filter="url(#g)">{b}</g>', defs))


def gather_glyphs():
    """The 4 gathering spots (v6 4.3): the map icon shows which runes you can aim for."""
    light = "#f6e6c0"
    tree = (f'<path d="M58,104 L60,70 L68,70 L70,104Z" fill="#8a5a2a" stroke="{INK}" stroke-width="5"/>'
            f'<path d="M64,20 C86,20 100,36 98,54 C104,66 92,80 76,76 C70,84 56,84 50,76 C34,80 24,66 30,54 C28,36 42,20 64,20Z" fill="#4aa84a" stroke="{INK}" stroke-width="5"/>'
            f'<circle cx="50" cy="48" r="7" fill="#e0302a" stroke="{INK}" stroke-width="3"/><circle cx="78" cy="56" r="7" fill="#e0302a" stroke="{INK}" stroke-width="3"/>')
    ore = (f'<path d="M24,96 L34,52 L62,34 L96,46 L104,96Z" fill="#6a6a72" stroke="{INK}" stroke-width="5" stroke-linejoin="round"/>'
           f'<path d="M44,66 L56,58 L60,72Z M72,54 L86,58 L80,70Z" fill="#ff8a2a" stroke="{INK}" stroke-width="3"/>'
           f'<path d="M30,30 L60,60" stroke="{INK}" stroke-width="12" stroke-linecap="round"/><path d="M30,30 L60,60" stroke="#c89a5a" stroke-width="6" stroke-linecap="round"/>'
           f'<path d="M16,40 Q30,14 46,22 Q34,26 30,44Z" fill="#c8d0dc" stroke="{INK}" stroke-width="4"/>')
    pond = (f'<ellipse cx="64" cy="78" rx="42" ry="22" fill="#2a5aa8" stroke="{INK}" stroke-width="5"/>'
            f'<ellipse cx="64" cy="74" rx="30" ry="12" fill="#4a8ad8" opacity="0.7"/>'
            f'<path d="M76,64 C86,50 98,52 100,40 C92,46 84,44 78,52 Z" fill="{light}" stroke="{INK}" stroke-width="4"/>'
            f'<path d="M40,20 L40,72" stroke="{INK}" stroke-width="5"/><path d="M40,20 Q60,30 58,60" fill="none" stroke="{light}" stroke-width="2.5"/>')
    shelf = (f'<rect x="24" y="24" width="80" height="84" rx="4" fill="#6a3a1a" stroke="{INK}" stroke-width="5"/>'
             f'<path d="M24,66 L104,66" stroke="{INK}" stroke-width="5"/>'
             f'<rect x="32" y="32" width="10" height="32" fill="#c83a3a" stroke="{INK}" stroke-width="3"/><rect x="44" y="36" width="10" height="28" fill="#3a6ac8" stroke="{INK}" stroke-width="3"/>'
             f'<rect x="58" y="30" width="12" height="34" fill="#3aa85a" stroke="{INK}" stroke-width="3"/>'
             f'<path d="M80,64 Q76,46 88,44 Q100,46 96,64Z" fill="#ffc21a" stroke="{INK}" stroke-width="3"/>'
             f'<rect x="34" y="74" width="12" height="30" fill="#d8b04a" stroke="{INK}" stroke-width="3"/><rect x="50" y="78" width="26" height="26" rx="5" fill="#8ad0ff" stroke="{INK}" stroke-width="3" opacity="0.9"/>')
    return {"tree": tree, "ore": ore, "pond": pond, "bookshelf": shelf}


def glyphs():
    sw = 6
    light = "#f6e6c0"
    # crossed wands with sparks
    fight = (
        f'<path d="M36,92 L88,40 M40,40 L92,92" stroke="{INK}" stroke-width="{sw + 8}" stroke-linecap="round"/>'
        f'<path d="M36,92 L88,40 M40,40 L92,92" stroke="#c89a5a" stroke-width="{sw}" stroke-linecap="round"/>'
        f'<path d="{star(88, 40, 13, 4, 4)}" fill="#fff4c0" stroke="{INK}" stroke-width="3"/>'
        f'<path d="{star(40, 40, 13, 4, 4)}" fill="#ffb060" stroke="{INK}" stroke-width="3"/>'
    )
    # horned skull
    elite = (
        f'<path d="M30,44 Q22,22 40,16 Q36,30 46,40Z M98,44 Q106,22 88,16 Q92,30 82,40Z" fill="{light}" stroke="{INK}" stroke-width="4"/>'
        f'<path d="M64,28 C42,28 34,44 36,60 C37,70 44,74 44,84 L84,84 C84,74 91,70 92,60 C94,44 86,28 64,28Z" fill="{light}" stroke="{INK}" stroke-width="5"/>'
        f'<circle cx="52" cy="60" r="9" fill="#d01a1a" stroke="{INK}" stroke-width="3"/><circle cx="76" cy="60" r="9" fill="#d01a1a" stroke="{INK}" stroke-width="3"/>'
        f'<path d="M64,68 L60,76 L68,76Z" fill="{INK}"/>'
        f'<path d="M52,84 L52,96 M64,84 L64,96 M76,84 L76,96 M46,96 L82,96" stroke="{INK}" stroke-width="4"/>'
    )
    # question mark in a swirl of stars
    event = (
        f'<path d="M46,48 Q46,28 64,28 Q84,28 84,46 Q84,58 70,64 Q64,67 64,78" fill="none" stroke="{INK}" stroke-width="{sw + 10}" stroke-linecap="round"/>'
        f'<path d="M46,48 Q46,28 64,28 Q84,28 84,46 Q84,58 70,64 Q64,67 64,78" fill="none" stroke="{light}" stroke-width="{sw + 2}" stroke-linecap="round"/>'
        f'<circle cx="64" cy="96" r="8" fill="{light}" stroke="{INK}" stroke-width="4"/>'
        f'<path d="{star(96, 34, 9, 3, 4)}" fill="#9ad0ff"/><path d="{star(32, 86, 7, 2.5, 4)}" fill="#9ad0ff"/>'
    )
    # coin pouch
    shop = (
        f'<path d="M48,40 Q64,50 80,40 L74,52 Q100,66 96,90 Q92,106 64,106 Q36,106 32,90 Q28,66 54,52Z" fill="#a8743a" stroke="{INK}" stroke-width="5" stroke-linejoin="round"/>'
        f'<path d="M50,52 Q64,58 78,52" fill="none" stroke="{INK}" stroke-width="5"/>'
        f'<path d="M46,30 Q56,40 64,32 Q72,40 82,30 L80,42 Q64,48 48,42Z" fill="#c8945a" stroke="{INK}" stroke-width="4"/>'
        f'<circle cx="64" cy="80" r="14" fill="#f0c050" stroke="{INK}" stroke-width="4"/>'
        f'<path d="M64,72 L64,88" stroke="#8a5a14" stroke-width="4"/>'
    )
    # candle flame over a cushion (rest)
    rest = (
        f'<path d="M30,92 Q64,76 98,92 Q100,104 64,106 Q28,104 30,92Z" fill="#7a2a3a" stroke="{INK}" stroke-width="5"/>'
        f'<rect x="54" y="52" width="20" height="40" rx="4" fill="#f4e4c0" stroke="{INK}" stroke-width="4"/>'
        f'<path d="M64,20 C74,32 78,40 72,48 C68,52 60,52 56,48 C50,40 56,32 64,20Z" fill="#ffb030" stroke="{INK}" stroke-width="4"/>'
        f'<path d="M64,32 C68,38 70,42 66,46 C64,48 62,47 61,45 C59,41 62,38 64,32Z" fill="#fff0a0"/>'
    )
    # crown
    boss = (
        f'<path d="M26,90 L22,42 L44,62 L64,30 L84,62 L106,42 L102,90Z" fill="#f0c050" stroke="{INK}" stroke-width="5" stroke-linejoin="round"/>'
        f'<rect x="26" y="88" width="76" height="14" rx="3" fill="#c8902a" stroke="{INK}" stroke-width="5"/>'
        f'<circle cx="64" cy="70" r="8" fill="#d0203a" stroke="{INK}" stroke-width="3"/>'
        f'<circle cx="22" cy="40" r="6" fill="#fff0b8" stroke="{INK}" stroke-width="3"/><circle cx="106" cy="40" r="6" fill="#fff0b8" stroke="{INK}" stroke-width="3"/><circle cx="64" cy="28" r="6" fill="#fff0b8" stroke="{INK}" stroke-width="3"/>'
    )
    return {"fight": fight, "elite": elite, "event": event, "shop": shop, "rest": rest, "boss": boss}


def gold_icon():
    defs = rad("cg", [(0, "#fff4c0"), (0.5, "#f0c040"), (1, "#a8701a")], 0.4, 0.35, 0.7)
    b = (f'<circle cx="32" cy="32" r="26" fill="url(#cg)" stroke="{INK}" stroke-width="5"/>'
         f'<circle cx="32" cy="32" r="17" fill="none" stroke="#8a5a14" stroke-width="3"/>'
         f'<path d="{star(32, 32, 11, 4, 4)}" fill="#fff8d0"/>')
    write("icon_gold.svg", svg(64, 64, b, defs))


def relic_icon():
    defs = lin("rg", GOLD)
    b = (f'<path d="M20,12 Q32,26 44,12" fill="none" stroke="{INK}" stroke-width="7"/>'
         f'<path d="M20,12 Q32,26 44,12" fill="none" stroke="url(#rg)" stroke-width="3"/>'
         f'<path d="M32,20 L50,38 L32,60 L14,38Z" fill="#3a8ad8" stroke="{INK}" stroke-width="5" stroke-linejoin="round"/>'
         f'<path d="M32,24 L44,38 L32,38Z" fill="#a8d8ff"/>'
         f'<circle cx="32" cy="20" r="5" fill="url(#rg)" stroke="{INK}" stroke-width="3"/>')
    write("icon_relic.svg", svg(64, 64, b, defs))


def app_icon():
    """Square 1024 icon: a gold star over twin peaks on deep night blue (works as a maskable icon)."""
    S = 1024
    defs = (rad("sky", [(0, "#3a2a7a"), (0.55, "#160e3a"), (1, "#07050f")], 0.5, 0.35, 0.8)
            + lin("peak", [(0, "#f6d27a"), (0.5, "#c08a2e"), (1, "#5a3810")])
            + lin("peak2", [(0, "#9a7aff"), (1, "#2a1a5a")])
            + rad("glow", [(0, "#fff4c0", 0.9), (0.4, "#ffd070", 0.35), (1, "#ffd070", 0)]))
    b = (f'<rect width="{S}" height="{S}" fill="url(#sky)"/>'
         + "".join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff" opacity="{o}"/>' for x, y, r, o in
                   [(220, 260, 6, 0.7), (800, 220, 5, 0.6), (700, 380, 4, 0.5), (300, 420, 4, 0.5), (860, 520, 5, 0.6), (160, 560, 4, 0.5)])
         + f'<circle cx="512" cy="340" r="260" fill="url(#glow)"/>'
         # back peak
         + f'<path d="M110,900 L400,480 L520,610 L650,450 L930,900Z" fill="url(#peak2)" stroke="{INK}" stroke-width="18" stroke-linejoin="round"/>'
         # front peak (gold)
         + f'<path d="M230,920 L512,520 L794,920Z" fill="url(#peak)" stroke="{INK}" stroke-width="22" stroke-linejoin="round"/>'
         + f'<path d="M512,520 L440,618 L486,602 L512,650 L540,600 L584,618Z" fill="#fff8e0" stroke="{INK}" stroke-width="12" stroke-linejoin="round"/>'
         + f'<path d="{star(512, 320, 160, 46, 4)}" fill="#fff4c8" stroke="{INK}" stroke-width="18" stroke-linejoin="round"/>'
         + f'<path d="{star(512, 320, 74, 24, 4, -math.pi / 4)}" fill="#ffd060" opacity="0.8"/>'
         + f'<rect x="0" y="890" width="{S}" height="{S - 890}" fill="#07050f"/>'
         + f'<path d="M0,890 L{S},890" stroke="{INK}" stroke-width="10"/>')
    text = svg(S, S, b, defs)
    (OUT.parent / "icons").mkdir(parents=True, exist_ok=True)
    (OUT.parent / "icons" / "app_icon.svg").write_text(text)
    print("wrote icons/app_icon.svg")


def main():
    for kind, g in glyphs().items():
        medallion(kind, g)
    for spot, g in gather_glyphs().items():
        medallion("gather", g, name=f"gather_{spot}")
    medallion("gather", gather_glyphs()["tree"])
    gold_icon()
    relic_icon()
    app_icon()


if __name__ == "__main__":
    main()


def gather_spots():
    """Big tappable objects for the gathering minigame (placeholders for art/gathering/gather_<spot>_act1)."""
    (OUT / "gathering").mkdir(parents=True, exist_ok=True)
    for spot, g in gather_glyphs().items():
        defs = rad("sh", [(0, "#000", 0.55), (1, "#000", 0)]) + grain("g", 0.16, 1.0, 9)
        b = (f'<ellipse cx="128" cy="232" rx="96" ry="18" fill="url(#sh)"/>'
             f'<g filter="url(#g)" transform="translate(0 4) scale(2)">{g}</g>')
        write(f"gathering/gather_{spot}_act1.svg", svg(256, 256, b, defs))


if __name__ == "__main__":
    gather_spots()
