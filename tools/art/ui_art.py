"""Card frames, card illustrations, portrait, buttons and icons."""
import math
import random
from common import svg, write, lin, rad, grain, blur, star, smooth_closed, INK

GOLD = [(0, "#fff0b8"), (0.35, "#e0b25a"), (0.7, "#9a6a28"), (1, "#5a3a14")]

# ------------------------------------------------------------------ card frame
CW, CH = 440, 632
ART = (36, 36, 404, 344)  # art window box (x0, y0, x1, y1)
TYPE_COLORS = {
    "spell": ("#7a1418", "#c22a2a", "#3a0608"),
    "ward": ("#173a6a", "#2f6fb8", "#0a1a34"),
    "growth": ("#1c4a1c", "#3a8a34", "#0a220a"),
    "jinx": ("#3a1450", "#6e2a92", "#1a0626"),
}


def arch(x0, y0, x1, y1):
    cx = (x0 + x1) / 2
    r = (x1 - x0) / 2
    return f"M{x0},{y1} L{x0},{y0 + r * 0.55} Q{x0},{y0} {cx},{y0} Q{x1},{y0} {x1},{y0 + r * 0.55} L{x1},{y1} Z"


def rrect(x0, y0, x1, y1, r):
    return (f"M{x0 + r},{y0} L{x1 - r},{y0} Q{x1},{y0} {x1},{y0 + r} L{x1},{y1 - r} Q{x1},{y1} {x1 - r},{y1} "
            f"L{x0 + r},{y1} Q{x0},{y1} {x0},{y1 - r} L{x0},{y0 + r} Q{x0},{y0} {x0 + r},{y0} Z")


def card_frame(kind):
    c1, c2, c3 = TYPE_COLORS[kind]
    defs = "".join([
        lin("metal", [(0, "#4a3e34"), (0.45, "#2a221c"), (1, "#14100c")]),
        lin("gold", GOLD),
        lin("goldH", GOLD, 0, 0, 1, 0),
        lin("rib", [(0, c2), (0.5, c1), (1, c3)]),
        lin("parch", [(0, "#f1e2bf"), (0.6, "#e2cc9c"), (1, "#c9ad78")]),
        rad("parchV", [(0.55, "#000", 0), (1, "#5a3a14", 0.45)]),
        grain("g", 0.16, 0.9, 2),
    ])
    outer = rrect(6, 6, CW - 6, CH - 6, 28)
    hole = arch(*ART)
    b = []
    b.append(f'<path d="{outer} {hole}" fill-rule="evenodd" fill="url(#metal)" stroke="{INK}" stroke-width="6"/>')
    # gold bevels
    b.append(f'<path d="{rrect(16, 16, CW - 16, CH - 16, 22)}" fill="none" stroke="url(#gold)" stroke-width="3" opacity="0.85"/>')
    b.append(f'<path d="{hole}" fill="none" stroke="{INK}" stroke-width="10"/>')
    b.append(f'<path d="{hole}" fill="none" stroke="url(#gold)" stroke-width="5"/>')
    # inner shadow along the art window top
    b.append(f'<path d="{hole}" fill="none" stroke="#000" stroke-width="22" opacity="0.35" transform="translate(0,6)" clip-path="url(#artClip)"/>')
    defs += f'<clipPath id="artClip"><path d="{hole}"/></clipPath>'
    # parchment
    px0, py0, px1, py1 = 34, 372, CW - 34, 570
    b.append(f'<path d="{rrect(px0, py0, px1, py1, 10)}" fill="url(#parch)" stroke="{INK}" stroke-width="5"/>')
    b.append(f'<path d="{rrect(px0, py0, px1, py1, 10)}" fill="url(#parchV)"/>')
    b.append(f'<path d="{rrect(px0 + 8, py0 + 8, px1 - 8, py1 - 8, 6)}" fill="none" stroke="#8a6a3a" stroke-width="2" opacity="0.6"/>')
    # ribbon with folded tails
    ry0, ry1 = 300, 368
    b.append(f'<path d="M2,{ry0 + 10} L30,{ry0 + 10} L30,{ry1 + 8} L2,{ry1 + 8} L16,{(ry0 + ry1) / 2 + 9}Z" fill="{c3}" stroke="{INK}" stroke-width="4"/>')
    b.append(f'<path d="M{CW - 2},{ry0 + 10} L{CW - 30},{ry0 + 10} L{CW - 30},{ry1 + 8} L{CW - 2},{ry1 + 8} L{CW - 16},{(ry0 + ry1) / 2 + 9}Z" fill="{c3}" stroke="{INK}" stroke-width="4"/>')
    b.append(f'<rect x="18" y="{ry0}" width="{CW - 36}" height="{ry1 - ry0}" fill="url(#rib)" stroke="{INK}" stroke-width="5"/>')
    b.append(f'<rect x="18" y="{ry0 + 5}" width="{CW - 36}" height="3" fill="url(#goldH)"/>')
    b.append(f'<rect x="18" y="{ry1 - 8}" width="{CW - 36}" height="3" fill="url(#goldH)"/>')
    b.append(f'<rect x="18" y="{ry0 + 8}" width="{CW - 36}" height="{(ry1 - ry0) * 0.35}" fill="#fff" opacity="0.10"/>')
    # bottom type plate
    b.append(f'<path d="M{CW / 2 - 82},{CH - 50} L{CW / 2 + 82},{CH - 50} L{CW / 2 + 96},{CH - 30} L{CW / 2 + 82},{CH - 10} '
             f'L{CW / 2 - 82},{CH - 10} L{CW / 2 - 96},{CH - 30}Z" fill="#1a1410" stroke="url(#gold)" stroke-width="3"/>')
    # corner studs
    for x, y in [(26, CH - 26), (CW - 26, CH - 26)]:
        b.append(f'<path d="{star(x, y, 9, 4, 4)}" fill="url(#gold)" stroke="{INK}" stroke-width="2"/>')
    write(f"card_frame_{kind}.svg", svg(CW, CH, f'<g filter="url(#g)">{"".join(b)}</g>', defs))


def card_back():
    defs = lin("metal", [(0, "#3a2e26"), (1, "#14100c")]) + lin("gold", GOLD) + rad("glow", [(0, "#4a8aff", 0.5), (1, "#0a1a40", 0)])
    b = [f'<path d="{rrect(6, 6, CW - 6, CH - 6, 28)}" fill="url(#metal)" stroke="{INK}" stroke-width="6"/>',
         f'<path d="{rrect(26, 26, CW - 26, CH - 26, 18)}" fill="#141a2a" stroke="url(#gold)" stroke-width="4"/>',
         f'<circle cx="{CW / 2}" cy="{CH / 2}" r="170" fill="url(#glow)"/>',
         f'<circle cx="{CW / 2}" cy="{CH / 2}" r="110" fill="none" stroke="url(#gold)" stroke-width="5"/>',
         f'<circle cx="{CW / 2}" cy="{CH / 2}" r="86" fill="none" stroke="url(#gold)" stroke-width="2"/>',
         f'<path d="{star(CW / 2, CH / 2, 80, 22, 4)}" fill="url(#gold)" stroke="{INK}" stroke-width="3"/>',
         f'<path d="{star(CW / 2, CH / 2, 50, 14, 4, -math.pi / 4)}" fill="#e0b25a" opacity="0.6"/>']
    write("card_back.svg", svg(CW, CH, "".join(b), defs))


def cost_orb():
    defs = "".join([lin("ring", [(0, "#f4f4f4"), (0.4, "#9aa0a8"), (1, "#3a3e44")]),
                    rad("orb", [(0, "#b8e4ff"), (0.35, "#3a8ae8"), (0.8, "#123a8a"), (1, "#061640")], 0.38, 0.32, 0.75)])
    b = (f'<circle cx="60" cy="60" r="54" fill="url(#ring)" stroke="{INK}" stroke-width="6"/>'
         f'<circle cx="60" cy="60" r="40" fill="url(#orb)" stroke="{INK}" stroke-width="4"/>'
         f'<ellipse cx="48" cy="44" rx="14" ry="8" fill="#fff" opacity="0.55" transform="rotate(-30 48 44)"/>')
    write("cost_orb.svg", svg(120, 120, b, defs))


# ------------------------------------------------------------------ card art
AW, AH = 368, 308


def art_bg(c_in, c_mid, c_out, seed=1, rays=True):
    rnd = random.Random(seed)
    d = rad("bgR", [(0, c_in), (0.45, c_mid), (1, c_out)], 0.5, 0.48, 0.7) + grain("g", 0.2, 1.1, seed) + blur("bl", 6) + blur("bl2", 14)
    b = [f'<rect width="{AW}" height="{AH}" fill="url(#bgR)"/>']
    if rays:
        r = []
        for i in range(14):
            a = i * math.pi * 2 / 14 + rnd.uniform(-0.1, 0.1)
            r.append(f'<path d="M{AW / 2},{AH / 2} L{AW / 2 + math.cos(a) * 400:.0f},{AH / 2 + math.sin(a) * 400:.0f} '
                     f'L{AW / 2 + math.cos(a + 0.12) * 400:.0f},{AH / 2 + math.sin(a + 0.12) * 400:.0f}Z" fill="#fff" opacity="0.06"/>')
        b.append("".join(r))
    for _ in range(26):
        b.append(f'<circle cx="{rnd.uniform(0, AW):.0f}" cy="{rnd.uniform(0, AH):.0f}" r="{rnd.uniform(0.8, 2.6):.1f}" fill="#fff" opacity="{rnd.uniform(0.2, 0.8):.2f}"/>')
    b.append(f'<rect width="{AW}" height="{AH}" fill="url(#vig)"/>')
    d += rad("vig", [(0.55, "#000", 0), (1, "#000", 0.7)])
    return d, "".join(b)


def finish(name, d, bg, fg):
    write(f"card_{name}.svg", svg(AW, AH, f'<g filter="url(#g)">{bg}{fg}</g>', d))


def art_zap():
    d, bg = art_bg("#fff6c0", "#3a7aff", "#0a1030", 1)
    bolt = "M206,26 L120,170 L176,170 L138,286 L262,128 L198,128 L246,26 Z"
    fg = (f'<path d="{bolt}" fill="#9ad0ff" opacity="0.7" filter="url(#bl2)"/>'
          f'<path d="{bolt}" fill="#fff6a0" stroke="{INK}" stroke-width="9" stroke-linejoin="round"/>'
          f'<path d="M214,40 L146,160 L176,160" stroke="#fff" stroke-width="6" fill="none" stroke-linejoin="round" opacity="0.9"/>'
          f'<path d="M186,182 L158,262" stroke="#e8a400" stroke-width="7" opacity="0.6"/>')
    finish("001", d, bg, fg)


def art_shield_charm():
    d, bg = art_bg("#c8f4ff", "#2a8ab0", "#061a28", 2)
    d += rad("bub", [(0, "#ffffff", 0.05), (0.75, "#8af0ff", 0.25), (0.95, "#e0a0ff", 0.7), (1, "#ffffff", 0.9)])
    fg = (f'<circle cx="184" cy="160" r="112" fill="url(#bub)" stroke="{INK}" stroke-width="7"/>'
          f'<path d="M134,108 Q150,82 184,74" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity="0.85" fill="none"/>'
          f'<path d="M184,98 L236,118 Q236,190 184,222 Q132,190 132,118 Z" fill="#cfe9ff" fill-opacity="0.35" stroke="#eaffff" stroke-width="6"/>'
          f'<path d="{star(184, 156, 26, 8, 4)}" fill="#fff" opacity="0.9"/>')
    finish("002", d, bg, fg)


def art_study():
    d, bg = art_bg("#fff2c0", "#2a5aa8", "#08102a", 3)
    d += lin("page", [(0, "#fffaf0"), (1, "#d8c8a0")])
    fg = (f'<ellipse cx="184" cy="150" rx="120" ry="80" fill="#ffe9a0" opacity="0.7" filter="url(#bl2)"/>'
          f'<path d="M60,226 Q120,196 184,222 Q248,196 308,226 L308,250 Q248,222 184,248 Q120,222 60,250Z" fill="#5a2a14" stroke="{INK}" stroke-width="7"/>'
          f'<path d="M70,218 Q124,150 184,214 L184,236 Q124,190 70,236Z" fill="url(#page)" stroke="{INK}" stroke-width="6"/>'
          f'<path d="M298,218 Q244,150 184,214 L184,236 Q244,190 298,236Z" fill="url(#page)" stroke="{INK}" stroke-width="6"/>'
          + "".join(f'<path d="M{86 + i * 6},{206 - i * 9} Q{130},{180 - i * 9} {170},{204 - i * 6}" stroke="#8a7a5a" stroke-width="2.5" fill="none"/>' for i in range(4))
          + "".join(f'<path d="M{282 - i * 6},{206 - i * 9} Q{238},{180 - i * 9} {198},{204 - i * 6}" stroke="#8a7a5a" stroke-width="2.5" fill="none"/>' for i in range(4))
          + "".join(f'<text x="{x}" y="{y}" font-family="serif" font-size="{s}" fill="#fff6c0" opacity="0.9">{ch}</text>'
                    for x, y, s, ch in [(150, 120, 30, "ᚠ"), (204, 96, 26, "ᛟ"), (176, 66, 22, "ᚱ"), (232, 140, 20, "ᛉ"), (120, 150, 18, "ᛃ")]))
    finish("003", d, bg, fg)


def art_spark_volley():
    d, bg = art_bg("#ffe6a0", "#c24a1a", "#200604", 5)
    fg = ""
    for x, y, r in [(100, 200, 46), (184, 130, 56), (272, 190, 46)]:
        fg += (f'<circle cx="{x}" cy="{y}" r="{r * 1.4}" fill="#ffb040" opacity="0.45" filter="url(#bl2)"/>'
               f'<path d="{star(x, y, r, r * 0.28, 4)}" fill="#fff4b0" stroke="{INK}" stroke-width="6" stroke-linejoin="round"/>'
               f'<path d="{star(x, y, r * 0.5, r * 0.14, 4, -math.pi / 4)}" fill="#fff"/>')
    fg += '<path d="M60,270 Q184,40 310,250" stroke="#ffd070" stroke-width="4" fill="none" stroke-dasharray="6 12" opacity="0.7"/>'
    finish("005", d, bg, fg)


def art_sticky_jam():
    d, bg = art_bg("#ffc0c8", "#8a1a3a", "#1a0410", 6)
    d += lin("glass", [(0, "#ffd0d8", 0.5), (0.3, "#c0203a", 0.95), (1, "#4a0612", 1)], 0, 0, 1, 0)
    fg = (f'<path d="M120,110 L248,110 L258,262 Q184,286 110,262 Z" fill="url(#glass)" stroke="{INK}" stroke-width="8"/>'
          f'<rect x="108" y="76" width="152" height="40" rx="8" fill="#f2e6c8" stroke="{INK}" stroke-width="7"/>'
          + "".join(f'<rect x="{112 + i * 18}" y="80" width="9" height="32" fill="#c0203a" opacity="0.8"/>' for i in range(8)) +
          f'<path d="M110,116 Q130,170 150,120 Q170,190 196,118 Q214,150 240,116" fill="#a8102a" stroke="{INK}" stroke-width="6"/>'
          f'<path d="M140,140 L140,240" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity="0.4"/>'
          f'<path d="M262,250 Q290,262 286,290 Q262,300 250,276Z" fill="#a8102a" stroke="{INK}" stroke-width="6"/>')
    finish("006", d, bg, fg)


def art_pillow_fort():
    d, bg = art_bg("#e0d0ff", "#5a3a9a", "#120a26", 7)
    fg = ""
    for x, y, w, h, c in [(70, 196, 120, 74, "#e8d4b0"), (182, 196, 120, 74, "#c8a0e0"), (126, 132, 120, 74, "#a0c4e8"), (226, 132, 100, 66, "#e8b0b0")]:
        fg += (f'<path d="{smooth_closed([(x, y), (x + w / 2, y - 10), (x + w, y), (x + w + 8, y + h / 2), (x + w, y + h), (x + w / 2, y + h + 8), (x, y + h), (x - 8, y + h / 2)])}" '
               f'fill="{c}" stroke="{INK}" stroke-width="7"/>'
               f'<path d="M{x + 14},{y + 16} Q{x + w / 2},{y + 8} {x + w - 14},{y + 16}" stroke="#fff" stroke-width="5" opacity="0.5" fill="none"/>'
               f'<circle cx="{x + w / 2}" cy="{y + h / 2}" r="5" fill="{INK}" opacity="0.6"/>')
    fg += f'<path d="M150,132 L150,60 L210,80 L150,96" fill="#e8262a" stroke="{INK}" stroke-width="6" stroke-linejoin="round"/>'
    finish("007", d, bg, fg)


def art_feather_shield():
    d, bg = art_bg("#d0fff0", "#2a8a7a", "#04201a", 8)
    fg = (f'<path d="M184,92 L262,118 Q262,214 184,264 Q106,214 106,118 Z" fill="#3a6aa8" stroke="{INK}" stroke-width="8"/>'
          f'<path d="M184,110 L244,130 Q244,206 184,244Z" fill="#5a8ad0"/>'
          f'<path d="M92,262 Q140,150 290,40 Q250,150 120,250 Z" fill="#f6f2e8" stroke="{INK}" stroke-width="7"/>'
          f'<path d="M92,262 L262,66" stroke="#8a7a6a" stroke-width="4"/>'
          + "".join(f'<path d="M{130 + i * 22},{220 - i * 25} L{150 + i * 22},{214 - i * 25}" stroke="#c8c0b0" stroke-width="3"/>' for i in range(6)))
    finish("016", d, bg, fg)


def art_ink_splash():
    d, bg = art_bg("#d8c0ff", "#3a2a6a", "#08061a", 9)
    rnd = random.Random(3)
    splash = smooth_closed([(184 + math.cos(a) * r, 200 + math.sin(a) * r * 0.55) for a, r in
                            [(i * math.pi / 8, rnd.uniform(70, 130)) for i in range(16)]])
    fg = (f'<path d="{splash}" fill="#0a0818" stroke="#6a4ad0" stroke-width="4"/>'
          + "".join(f'<circle cx="{184 + math.cos(a) * 150:.0f}" cy="{200 + math.sin(a) * 80:.0f}" r="{rnd.uniform(5, 12):.0f}" fill="#0a0818" stroke="#6a4ad0" stroke-width="2"/>'
                    for a in [0.2, 1.1, 2.2, 2.9, 3.6, 4.4, 5.4]) +
          f'<g transform="rotate(-38 160 120)"><path d="M130,60 L190,60 L196,150 Q160,166 124,150 Z" fill="#2a2440" stroke="{INK}" stroke-width="7"/>'
          f'<rect x="144" y="38" width="32" height="26" fill="#8a5a2a" stroke="{INK}" stroke-width="6"/>'
          f'<path d="M140,80 L140,140" stroke="#fff" stroke-width="7" opacity="0.35" stroke-linecap="round"/></g>')
    finish("020", d, bg, fg)


def art_generic(kind, name):
    cols = {"spell": ("#ffd0a0", "#a83a1a", "#200604"), "ward": ("#c8e4ff", "#2a5a9a", "#060e20"),
            "growth": ("#d8ffc0", "#2a7a2a", "#061a06"), "jinx": ("#e0c0ff", "#5a1a7a", "#12041a")}[kind]
    d, bg = art_bg(*cols, seed=len(kind))
    fg = (f'<circle cx="184" cy="154" r="96" fill="none" stroke="#fff3c0" stroke-width="5" opacity="0.85"/>'
          f'<circle cx="184" cy="154" r="70" fill="none" stroke="#fff3c0" stroke-width="2" opacity="0.7"/>'
          f'<path d="{star(184, 154, 60, 16, 5)}" fill="#fff3c0" opacity="0.9" stroke="{INK}" stroke-width="4"/>')
    finish(name, d, bg, fg)


# ------------------------------------------------------------------ portrait and buttons
def ring_frame(name, inner_fill_defs="", inner="", ring=("#f0d090", "#8a6a30", "#3a2810")):
    defs = lin("ring", [(0, ring[0]), (0.5, ring[1]), (1, ring[2])]) + lin("gold", GOLD) + inner_fill_defs + grain("g", 0.14, 1.0, 4)
    b = (f'<circle cx="150" cy="150" r="140" fill="url(#ring)" stroke="{INK}" stroke-width="8"/>'
         f'<circle cx="150" cy="150" r="126" fill="#0c0806" stroke="{INK}" stroke-width="4"/>'
         + inner +
         f'<circle cx="150" cy="150" r="118" fill="none" stroke="#000" stroke-width="10" opacity="0.45"/>'
         f'<circle cx="150" cy="150" r="124" fill="none" stroke="url(#gold)" stroke-width="5"/>'
         + "".join(f'<path d="{star(150 + math.cos(a) * 133, 150 + math.sin(a) * 133, 10, 4, 4)}" fill="#fff0c0" stroke="{INK}" stroke-width="2"/>'
                   for a in [math.pi * k / 2 + math.pi / 4 for k in range(4)]))
    write(name, svg(300, 300, f'<g filter="url(#g)">{b}</g>', defs))


def portrait():
    defs = (rad("pbg", [(0, "#4ad0d0"), (0.5, "#146a7a"), (1, "#04141c")], 0.5, 0.4, 0.7)
            + lin("hat", [(0, "#3a2a7a"), (1, "#120a30")], 0, 0, 1, 0)
            + lin("cloak", [(0, "#2a1e5a"), (1, "#0a0820")])
            + rad("face", [(0, "#c08a6a"), (1, "#3a2018")], 0.5, 0.2, 0.8)
            + rad("eyeG", [(0, "#8affff", 0.9), (1, "#00e0ff", 0)])
            + '<clipPath id="pc"><circle cx="150" cy="150" r="122"/></clipPath>')
    inner = ('<g clip-path="url(#pc)">'
             '<rect width="300" height="300" fill="url(#pbg)"/>'
             # shoulders and cloak
             f'<path d="M30,300 Q50,210 150,200 Q250,210 270,300Z" fill="url(#cloak)" stroke="{INK}" stroke-width="7"/>'
             f'<path d="M110,206 L150,262 L190,206" fill="#c22a2a" stroke="{INK}" stroke-width="6"/>'
             f'<path d="M124,220 L150,256 L176,220" fill="none" stroke="#e0b25a" stroke-width="5"/>'
             # face in shadow
             f'<path d="M104,140 Q104,214 150,222 Q196,214 196,140 Z" fill="url(#face)" stroke="{INK}" stroke-width="7"/>'
             f'<path d="M104,140 Q150,178 196,140 L196,170 Q150,190 104,170Z" fill="#000" opacity="0.55"/>'
             # glowing eyes
             '<circle cx="130" cy="166" r="18" fill="url(#eyeG)"/><circle cx="170" cy="166" r="18" fill="url(#eyeG)"/>'
             f'<path d="M120,166 Q130,158 140,166 Q130,170 120,166Z" fill="#dfffff"/><path d="M160,166 Q170,158 180,166 Q170,170 160,166Z" fill="#dfffff"/>'
             f'<path d="M138,198 Q150,204 162,198" stroke="{INK}" stroke-width="4" fill="none"/>'
             # hat
             f'<path d="M60,150 Q150,120 240,150 Q150,170 60,150Z" fill="#1a1240" stroke="{INK}" stroke-width="7"/>'
             f'<path d="M100,146 Q120,80 150,40 Q176,20 214,30 Q186,44 182,70 Q190,110 200,146 Q150,132 100,146Z" fill="url(#hat)" stroke="{INK}" stroke-width="7"/>'
             f'<path d="M104,134 Q150,120 198,134 L200,146 Q150,132 102,146Z" fill="#e0b25a" stroke="{INK}" stroke-width="4"/>'
             f'<path d="{star(160, 100, 14, 5, 5)}" fill="#fff0b0" stroke="{INK}" stroke-width="3"/>'
             '</g>')
    ring_frame("portrait.svg", defs, inner)


def end_turn_button():
    defs = (rad("bbg", [(0, "#4aa070"), (0.6, "#14482c"), (1, "#041a0e")], 0.5, 0.4, 0.7) + lin("sand", [(0, "#ffe0a0"), (1, "#c08a3a")]))
    inner = (f'<circle cx="150" cy="150" r="122" fill="url(#bbg)"/>'
             f'<path d="M100,80 L200,80 L200,92 Q200,140 160,150 Q200,160 200,208 L200,220 L100,220 L100,208 Q100,160 140,150 Q100,140 100,92Z" '
             f'fill="#d8f0e0" fill-opacity="0.25" stroke="#f0e0b0" stroke-width="8" stroke-linejoin="round"/>'
             f'<path d="M116,104 L184,104 Q176,134 150,144 Q124,134 116,104Z" fill="url(#sand)"/>'
             f'<path d="M150,150 L150,196" stroke="#ffe0a0" stroke-width="4"/>'
             f'<path d="M116,212 Q150,180 184,212Z" fill="url(#sand)"/>'
             f'<rect x="86" y="68" width="128" height="16" rx="6" fill="#c8a050" stroke="{INK}" stroke-width="5"/>'
             f'<rect x="86" y="216" width="128" height="16" rx="6" fill="#c8a050" stroke="{INK}" stroke-width="5"/>')
    ring_frame("btn_end_turn.svg", defs, inner)


def mana_gem():
    defs = (rad("mg", [(0, "#d0f0ff"), (0.35, "#4a9aff"), (0.8, "#1a3aa8"), (1, "#081a5a")], 0.4, 0.3, 0.8))
    inner = (f'<circle cx="150" cy="150" r="122" fill="url(#mg)"/>'
             f'<path d="{star(150, 150, 96, 30, 4)}" fill="#fff" opacity="0.10"/>'
             f'<ellipse cx="112" cy="96" rx="40" ry="22" fill="#fff" opacity="0.35" transform="rotate(-30 112 96)"/>')
    ring_frame("mana_gem.svg", defs, inner, ring=("#e8eef8", "#7a8aa0", "#2a3240"))


def hp_badge():
    defs = lin("bm", [(0, "#5a4a3c"), (1, "#18120e")]) + lin("gold", GOLD)
    d = "M60,8 L108,22 Q110,84 60,116 Q10,84 12,22 Z"
    b = (f'<path d="{d}" fill="url(#bm)" stroke="{INK}" stroke-width="6"/>'
         f'<path d="M60,18 L98,29 Q99,80 60,105 Q21,80 22,29 Z" fill="none" stroke="url(#gold)" stroke-width="4"/>'
         f'<path d="M60,8 L60,0 M48,6 L60,0 L72,6" stroke="url(#gold)" stroke-width="4" fill="none"/>')
    write("hp_badge.svg", svg(120, 124, b, defs))


# ------------------------------------------------------------------ icons (64x64 glyphs)
def icon(name, body, defs=""):
    write(f"icon_{name}.svg", svg(64, 64, body, defs))


def icons():
    sw = 4
    icon("attack", f'<path d="M12,52 L46,18 L50,6 L58,14 L46,18 M12,52 L18,58 M8,46 L22,60 M14,44 L20,50" fill="none" stroke="{INK}" stroke-width="{sw + 5}" stroke-linecap="round" stroke-linejoin="round"/>'
                   f'<path d="M12,52 L46,18 L50,6 L58,14 L46,18" fill="#e8eef4" stroke="#e8eef4" stroke-width="{sw}" stroke-linejoin="round"/>'
                   f'<path d="M8,46 L22,60" stroke="#c89a3a" stroke-width="{sw + 2}" stroke-linecap="round"/>')
    icon("block", f'<path d="M32,4 L56,12 Q56,42 32,60 Q8,42 8,12 Z" fill="#4a8ad8" stroke="{INK}" stroke-width="5"/>'
                  f'<path d="M32,12 L48,17 Q48,38 32,50Z" fill="#8ac0ff"/>')
    icon("armor", f'<path d="M12,14 Q32,2 52,14 L52,38 Q32,62 12,38Z" fill="#9aa0aa" stroke="{INK}" stroke-width="5"/>'
                  f'<path d="M20,22 L44,22 M20,32 L44,32" stroke="{INK}" stroke-width="4"/><path d="M32,14 L32,52" stroke="#e0e4ea" stroke-width="3"/>')
    icon("debuff", f'<path d="M32,6 C14,6 8,20 10,32 C12,40 18,42 18,50 L46,50 C46,42 52,40 54,32 C56,20 50,6 32,6Z" fill="#cfe8a8" stroke="{INK}" stroke-width="5"/>'
                   f'<circle cx="23" cy="30" r="7" fill="{INK}"/><circle cx="41" cy="30" r="7" fill="{INK}"/>'
                   f'<path d="M24,50 L24,58 M32,50 L32,58 M40,50 L40,58" stroke="{INK}" stroke-width="4"/>'
                   f'<path d="M20,58 L44,58" stroke="{INK}" stroke-width="4"/>')
    icon("buff", f'<path d="M32,4 L56,30 L42,30 L42,58 L22,58 L22,30 L8,30 Z" fill="#ffb03a" stroke="{INK}" stroke-width="5" stroke-linejoin="round"/>'
                 f'<path d="M32,12 L46,26 L36,26 L36,52" stroke="#ffe0a0" stroke-width="4" fill="none"/>')
    icon("heal", f'<path d="M32,56 C10,40 4,28 10,18 C16,8 28,10 32,20 C36,10 48,8 54,18 C60,28 54,40 32,56Z" fill="#e8304a" stroke="{INK}" stroke-width="5"/>'
                 f'<path d="M32,24 L32,44 M22,34 L42,34" stroke="#fff" stroke-width="6" stroke-linecap="round"/>')
    icon("weak", f'<path d="M14,50 L30,34 M36,28 L50,14 L54,6 L58,10 L50,14" stroke="{INK}" stroke-width="9" stroke-linecap="round" fill="none"/>'
                 f'<path d="M14,50 L30,34 M36,28 L50,14 L54,6 L58,10 L50,14" stroke="#b8c0c8" stroke-width="4" stroke-linecap="round" fill="none"/>'
                 f'<path d="M26,26 L40,40" stroke="#e83030" stroke-width="5" stroke-linecap="round"/>')
    icon("exposed", f'<path d="M32,4 L56,12 Q56,42 32,60 Q8,42 8,12 Z" fill="#e8c040" stroke="{INK}" stroke-width="5"/>'
                    f'<path d="M32,8 L28,24 L38,32 L26,46 L32,58" stroke="{INK}" stroke-width="5" fill="none" stroke-linejoin="round"/>')
    icon("power", f'<path d="M32,4 C40,18 54,24 50,42 C48,54 40,60 32,60 C22,60 12,52 14,40 C16,30 24,28 24,18 C30,24 30,30 34,30 C36,20 32,12 32,4Z" fill="#ff6a1a" stroke="{INK}" stroke-width="5"/>'
                  f'<path d="M32,30 C38,38 42,44 38,52 C34,56 28,54 26,48 C24,42 30,40 32,30Z" fill="#ffd060"/>')
    icon("thorns", f'<path d="{star(32, 32, 28, 12, 8)}" fill="#6a8a3a" stroke="{INK}" stroke-width="4" stroke-linejoin="round"/><circle cx="32" cy="32" r="10" fill="#3a5a1a"/>')
    icon("mend", f'<path d="M32,58 C32,40 20,34 12,30 C26,26 32,34 32,40 C32,24 40,12 54,8 C50,22 44,34 32,40" fill="#5ad06a" stroke="{INK}" stroke-width="4" stroke-linejoin="round"/>')
    icon("deck", f'<rect x="16" y="10" width="34" height="46" rx="5" fill="#2a3a6a" stroke="{INK}" stroke-width="4"/>'
                 f'<rect x="10" y="6" width="34" height="46" rx="5" fill="#3a5aa8" stroke="{INK}" stroke-width="4"/>'
                 f'<path d="{star(27, 29, 10, 3, 4)}" fill="#e0b25a"/>')
    icon("discard", f'<rect x="14" y="12" width="34" height="46" rx="5" fill="#5a2a1a" stroke="{INK}" stroke-width="4" transform="rotate(14 31 35)"/>'
                    f'<rect x="12" y="8" width="34" height="46" rx="5" fill="#8a3a22" stroke="{INK}" stroke-width="4" transform="rotate(-8 29 31)"/>')
    icon("gear", f'<path d="{star(32, 32, 28, 20, 8, 0)}" fill="#c8a050" stroke="{INK}" stroke-width="4" stroke-linejoin="round"/><circle cx="32" cy="32" r="10" fill="#1a1410" stroke="{INK}" stroke-width="3"/>')


def main():
    for k in TYPE_COLORS:
        card_frame(k)
    card_back()
    cost_orb()
    art_zap()
    art_shield_charm()
    art_study()
    art_spark_volley()
    art_sticky_jam()
    art_pillow_fort()
    art_feather_shield()
    art_ink_splash()
    for k in TYPE_COLORS:
        art_generic(k, f"generic_{k}")
    portrait()
    end_turn_button()
    mana_gem()
    hp_badge()
    icons()


if __name__ == "__main__":
    main()
