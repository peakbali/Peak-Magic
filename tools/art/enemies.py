"""Act 1 enemies: Grumpy Muffin, Sour Lemon Tart, Jelly Wobbler.

Dark storybook look: heavy ink outlines, cel shading, warm rim light from
the hall's candles and glowing eyes. 600x600 each, feet at about y=520.
"""
import math
import random
from common import svg, write, lin, rad, grain, blur, star, smooth_closed, INK

S = 600


def union(circles, fill, stroke_w=10, extra=""):
    """Draw overlapping circles as one inked shape (outline pass, then fill pass)."""
    outline = "".join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{INK}" stroke="{INK}" stroke-width="{stroke_w * 2}"/>' for x, y, r in circles)
    fills = "".join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" {extra}/>' for x, y, r in circles)
    return outline + fills


def clip_circles(id_, circles):
    return f'<clipPath id="{id_}">' + "".join(f'<circle cx="{x}" cy="{y}" r="{r}"/>' for x, y, r in circles) + "</clipPath>"


def floor_shadow(cx=300, cy=528, rx=180, ry=30):
    return f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="#000" opacity="0.55" filter="url(#sh)"/>'


def glow_eye(x, y, r, color, hot="#fff3c4", look=(0, 0)):
    lx, ly = look
    return (
        f'<circle cx="{x}" cy="{y}" r="{r * 2.4}" fill="url(#eyeGlow)"/>'
        f'<ellipse cx="{x}" cy="{y}" rx="{r * 1.25}" ry="{r}" fill="{INK}"/>'
        f'<circle cx="{x + lx}" cy="{y + ly}" r="{r * 0.62}" fill="{color}"/>'
        f'<circle cx="{x + lx}" cy="{y + ly}" r="{r * 0.28}" fill="{hot}"/>'
    )


# --------------------------------------------------------------- muffin
def muffin():
    dome = [(300, 205, 118), (200, 262, 82), (400, 262, 82), (245, 168, 86), (360, 172, 84),
            (300, 290, 112), (150, 312, 52), (450, 312, 52), (300, 120, 62)]
    defs = "".join([
        lin("cup", [(0, "#3a0c10"), (0.3, "#7a1d22"), (0.55, "#9a2a2c"), (1, "#2a080a")], 0, 0, 1, 0),
        rad("dough", [(0, "#f0b46a"), (0.5, "#c17436"), (1, "#6a3416")], 0.62, 0.3, 0.75),
        rad("berry", [(0, "#6c6bd0"), (0.45, "#2f2a78"), (1, "#120e33")], 0.35, 0.3, 0.7),
        rad("fist", [(0, "#f6c58a"), (0.6, "#c98a4e"), (1, "#7a4420")], 0.4, 0.35, 0.7),
        rad("eyeGlow", [(0, "#ff6a1a", 0.75), (1, "#ff3a00", 0)]),
        clip_circles("domeClip", dome),
        grain("grain", 0.18, 1.3, 11),
        blur("sh", 8),
    ])
    b = [floor_shadow(rx=170)]
    # arms behind the cup
    b.append(f'<path d="M196,430 Q150,440 122,410" stroke="{INK}" stroke-width="30" fill="none" stroke-linecap="round"/>'
             f'<path d="M196,430 Q150,440 122,410" stroke="#c98a4e" stroke-width="16" fill="none" stroke-linecap="round"/>'
             f'<path d="M404,430 Q452,440 478,410" stroke="{INK}" stroke-width="30" fill="none" stroke-linecap="round"/>'
             f'<path d="M404,430 Q452,440 478,410" stroke="#c98a4e" stroke-width="16" fill="none" stroke-linecap="round"/>')
    # paper cup
    cup = "M168,338 L432,338 L398,522 L202,522 Z"
    b.append(f'<path d="{cup}" fill="url(#cup)" stroke="{INK}" stroke-width="10" stroke-linejoin="round"/>')
    pleats = []
    for i in range(1, 12):
        f = i / 12
        x0 = 168 + (432 - 168) * f
        x1 = 202 + (398 - 202) * f
        pleats.append(f'<path d="M{x0:.0f},342 L{x1:.0f},518" stroke="#1a0406" stroke-width="4" opacity="0.8"/>')
        pleats.append(f'<path d="M{x0 + 5:.0f},342 L{x1 + 4:.0f},518" stroke="#d0525a" stroke-width="2" opacity="0.35"/>')
    b.extend(pleats)
    b.append(f'<path d="M386,345 L362,515" stroke="#ff9a7a" stroke-width="6" opacity="0.25"/>')
    # muffin top
    b.append(union(dome, "url(#dough)", 7))
    # shading inside the dome
    b.append('<g clip-path="url(#domeClip)">'
             '<ellipse cx="190" cy="360" rx="230" ry="120" fill="#3a1606" opacity="0.55"/>'
             '<ellipse cx="380" cy="120" rx="120" ry="70" fill="#ffd9a0" opacity="0.35"/>'
             '<path d="M120,330 Q300,420 480,330 L480,420 L120,420Z" fill="#2a0e04" opacity="0.6"/>'
             # crispy cracks
             f'<path d="M240,120 Q262,150 250,176 M330,110 Q318,140 338,160 M300,60 Q296,90 310,100 M180,230 Q205,240 210,262 M420,228 Q398,242 396,262" '
             f'stroke="{INK}" stroke-width="5" fill="none" stroke-linecap="round"/>'
             '</g>')
    # rim light along the top-right
    b.append('<g clip-path="url(#domeClip)"><path d="M300,62 Q420,70 486,250" stroke="#ffcf8a" stroke-width="12" fill="none" opacity="0.55" stroke-linecap="round"/></g>')
    # blueberries
    rnd = random.Random(4)
    for x, y, r in [(200, 210, 19), (262, 128, 15), (350, 120, 17), (420, 232, 18), (160, 286, 14), (452, 300, 13),
                    (300, 168, 13), (230, 248, 11), (380, 205, 12), (300, 88, 12)]:
        b.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="url(#berry)" stroke="{INK}" stroke-width="4"/>'
                 f'<circle cx="{x - r * 0.35:.0f}" cy="{y - r * 0.35:.0f}" r="{r * 0.22:.1f}" fill="#d9d8ff" opacity="0.8"/>'
                 f'<path d="{star(x + r * 0.2, y + r * 0.2, r * 0.3, r * 0.1, 5)}" fill="#0b0820" opacity="0.7"/>')
    # face: furrowed brows, glowing eyes, gritted teeth
    b.append(f'<path d="M212,232 L292,262 L286,276 L206,252Z" fill="{INK}"/>'
             f'<path d="M388,232 L308,262 L314,276 L394,252Z" fill="{INK}"/>')
    b.append(glow_eye(252, 285, 16, "#ff7a1a", look=(4, 2)))
    b.append(glow_eye(348, 285, 16, "#ff7a1a", look=(-4, 2)))
    b.append(f'<path d="M232,338 Q300,312 368,338 Q300,350 232,338Z" fill="{INK}" stroke="{INK}" stroke-width="8" stroke-linejoin="round"/>')
    teeth = "".join(f'<rect x="{248 + i * 18}" y="{326 + (2 if i in (0, 5) else 0)}" width="15" height="12" rx="2" fill="#f2e6c8"/>' for i in range(6))
    b.append(teeth)
    # fists
    for cx, cy in [(112, 398), (488, 398)]:
        b.append(f'<circle cx="{cx}" cy="{cy}" r="34" fill="url(#fist)" stroke="{INK}" stroke-width="8"/>'
                 f'<path d="M{cx - 20},{cy - 10} Q{cx - 10},{cy - 18} {cx},{cy - 10} Q{cx + 10},{cy - 18} {cx + 20},{cy - 10}" stroke="{INK}" stroke-width="4" fill="none"/>'
                 f'<path d="M{cx - 14},{cy + 6} Q{cx},{cy + 14} {cx + 16},{cy + 4}" stroke="{INK}" stroke-width="4" fill="none"/>')
    # comic anger mark
    b.append('<g transform="translate(450,110) rotate(12)">'
             f'<path d="M-26,-6 Q-8,-8 -6,-26 M6,-26 Q8,-8 26,-6 M26,6 Q8,8 6,26 M-6,26 Q-8,8 -26,6" stroke="{INK}" stroke-width="14" fill="none" stroke-linecap="round"/>'
             '<path d="M-26,-6 Q-8,-8 -6,-26 M6,-26 Q8,-8 26,-6 M26,6 Q8,8 6,26 M-6,26 Q-8,8 -26,6" stroke="#e8262a" stroke-width="7" fill="none" stroke-linecap="round"/>'
             '</g>')
    write("enemy_grumpy_muffin.svg", svg(S, S, f'<g filter="url(#grain)">{"".join(b)}</g>', defs))


# --------------------------------------------------------------- lemon tart
def tart():
    defs = "".join([
        lin("crust", [(0, "#5a2c0e"), (0.25, "#b5702c"), (0.5, "#e0a050"), (0.75, "#a8622a"), (1, "#4a220a")], 0, 0, 1, 0),
        rad("curd", [(0, "#fff38a"), (0.45, "#f5c518"), (0.85, "#c07c06"), (1, "#7a4a04")], 0.6, 0.3, 0.8),
        rad("meringue", [(0, "#fffaf0"), (0.6, "#f0dcb8"), (1, "#b88a52")], 0.4, 0.3, 0.8),
        rad("lemon", [(0, "#fff9b0"), (0.7, "#ffe04a"), (1, "#e0a800")]),
        rad("eyeGlow", [(0, "#c8ff3a", 0.75), (1, "#8aff00", 0)]),
        grain("grain", 0.18, 1.3, 21),
        blur("sh", 8),
        '<clipPath id="domeClip"><path id="domeP" d="M128,372 C120,250 190,170 300,168 C410,170 480,250 472,372 Z"/></clipPath>',
    ])
    b = [floor_shadow(rx=210)]
    # crust: back rim, fluted wall, front rim
    flutes = []
    n = 18
    for i in range(n + 1):
        a = math.pi * i / n
        x = 300 - math.cos(a) * 206
        flutes.append((x, 372 + math.sin(a) * 52))
    wall_top = " ".join(f"L{x:.0f},{y:.0f}" for x, y in flutes)
    wall = f"M94,372 {wall_top[1:] if wall_top.startswith('L') else wall_top} L496,372 L478,470 Q300,540 122,470 Z"
    wall = "M94,372 " + " ".join(f"L{x:.0f},{y:.0f}" for x, y in flutes) + " L478,470 Q300,540 122,470 Z"
    b.append(f'<path d="{wall}" fill="url(#crust)" stroke="{INK}" stroke-width="10" stroke-linejoin="round"/>')
    for i in range(1, n):
        a = math.pi * i / n
        x = 300 - math.cos(a) * 206
        y = 372 + math.sin(a) * 52
        bx = 300 - math.cos(a) * 180
        by = 470 + math.sin(a) * 40
        b.append(f'<path d="M{x:.0f},{y:.0f} L{bx:.0f},{by:.0f}" stroke="#3a1804" stroke-width="5" opacity="0.75"/>')
        b.append(f'<path d="M{x + 7:.0f},{y + 2:.0f} L{bx + 6:.0f},{by:.0f}" stroke="#ffd08a" stroke-width="3" opacity="0.35"/>')
    # lemon curd dome rising out of the crust
    b.append(f'<path d="M128,372 C120,250 190,170 300,168 C410,170 480,250 472,372 Z" fill="url(#curd)" stroke="{INK}" stroke-width="10"/>')
    b.append('<g clip-path="url(#domeClip)">'
             '<ellipse cx="190" cy="380" rx="200" ry="110" fill="#8a4a02" opacity="0.45"/>'
             '<ellipse cx="370" cy="215" rx="70" ry="34" fill="#fffbd0" opacity="0.55" transform="rotate(-20 370 215)"/>'
             '<ellipse cx="400" cy="250" rx="16" ry="8" fill="#fff" opacity="0.8" transform="rotate(-30 400 250)"/>'
             '</g>')
    # crust front lip over the curd
    lip = "M94,372 Q300,440 506,372 Q300,462 94,372 Z"
    b.append(f'<path d="{lip}" fill="#c98438" stroke="{INK}" stroke-width="8" stroke-linejoin="round"/>')
    # meringue crown
    peaks = [(190, 205, 40), (240, 168, 48), (300, 150, 56), (360, 168, 48), (410, 205, 40)]
    for x, y, r in peaks:
        d = f"M{x - r},{y + r * 0.5} Q{x - r * 0.6},{y - r * 0.6} {x + r * 0.1},{y - r * 1.25} Q{x},{y - r * 0.4} {x + r},{y + r * 0.5} Z"
        b.append(f'<path d="{d}" fill="url(#meringue)" stroke="{INK}" stroke-width="7" stroke-linejoin="round"/>')
        b.append(f'<path d="M{x + r * 0.1},{y - r * 1.25} Q{x - r * 0.05},{y - r * 0.9} {x - r * 0.15},{y - r * 0.8}" stroke="#7a3a10" stroke-width="7" stroke-linecap="round"/>')
    # lemon slice hat
    b.append('<g transform="translate(352,92) rotate(24)">'
             f'<path d="M-62,0 A62,62 0 0 1 62,0 Z" fill="url(#lemon)" stroke="{INK}" stroke-width="8"/>'
             f'<path d="M-50,-2 A50,50 0 0 1 50,-2" fill="none" stroke="#fff6c0" stroke-width="6"/>'
             + "".join(f'<path d="M0,-4 L{math.cos(math.pi + a) * 44:.0f},{math.sin(math.pi + a) * 44 - 4:.0f}" stroke="#e8b400" stroke-width="4"/>'
                       for a in [0.45, 0.95, 1.5, 2.05, 2.6]) +
             '</g>')
    # face: deep scowl, sickly glowing eyes, puckered mouth
    b.append(f'<path d="M196,250 Q240,236 290,270 L284,282 Q240,258 200,266Z" fill="{INK}"/>'
             f'<path d="M404,250 Q360,236 310,270 L316,282 Q360,258 400,266Z" fill="{INK}"/>')
    for x, flip in [(248, 1), (352, -1)]:
        b.append(f'<circle cx="{x}" cy="298" r="40" fill="url(#eyeGlow)"/>'
                 f'<path d="M{x - 34},290 Q{x},274 {x + 34},296 Q{x},320 {x - 34},290Z" fill="{INK}"/>'
                 f'<ellipse cx="{x + 3 * flip}" cy="298" rx="12" ry="10" fill="#c8ff3a"/>'
                 f'<circle cx="{x + 3 * flip}" cy="298" r="3.5" fill="#f8ffd8"/>')
    # puckered mouth with wrinkles
    b.append(f'<ellipse cx="300" cy="346" rx="17" ry="14" fill="{INK}"/>'
             f'<ellipse cx="300" cy="348" rx="8" ry="6" fill="#5a0a0a"/>')
    for a in range(0, 360, 40):
        r = math.radians(a)
        b.append(f'<path d="M{300 + math.cos(r) * 22:.0f},{346 + math.sin(r) * 19:.0f} L{300 + math.cos(r) * 34:.0f},{346 + math.sin(r) * 29:.0f}" '
                 f'stroke="{INK}" stroke-width="4" stroke-linecap="round"/>')
    # sour sweat drop
    b.append(f'<path d="M150,250 Q138,272 150,282 Q164,272 150,250Z" fill="#bff0ff" stroke="{INK}" stroke-width="5"/>')
    write("enemy_sour_lemon_tart.svg", svg(S, S, f'<g filter="url(#grain)">{"".join(b)}</g>', defs))


# --------------------------------------------------------------- jelly
def jelly():
    defs = "".join([
        rad("jel", [(0, "#d8ff8a", 0.95), (0.35, "#6ee03a", 0.9), (0.8, "#1f8a1a", 0.92), (1, "#0a4a0c", 0.95)], 0.6, 0.35, 0.8),
        lin("plate", [(0, "#8a8a94"), (0.5, "#3a3a44"), (1, "#16161c")]),
        rad("cherry", [(0, "#ff8a8a"), (0.4, "#d0101e"), (1, "#4a0008")], 0.35, 0.3, 0.7),
        rad("eyeGlow", [(0, "#f6ff5a", 0.8), (1, "#d0ff00", 0)]),
        rad("core", [(0, "#0a3a08", 0.55), (1, "#0a3a08", 0)]),
        grain("grain", 0.16, 1.3, 31),
        blur("sh", 8),
        blur("soft", 3),
    ])
    body = ("M128,486 C112,420 130,330 168,268 C186,232 196,190 214,166 C240,130 360,130 386,166 "
            "C404,190 414,232 432,268 C470,330 488,420 472,486 Q300,520 128,486 Z")
    defs += f'<clipPath id="jc"><path d="{body}"/></clipPath>'
    b = [floor_shadow(rx=220, cy=520)]
    # plate
    b.append(f'<ellipse cx="300" cy="500" rx="232" ry="44" fill="url(#plate)" stroke="{INK}" stroke-width="9"/>'
             f'<ellipse cx="300" cy="494" rx="190" ry="30" fill="#24242c" opacity="0.8"/>')
    # puddle drips
    b.append(f'<path d="M118,488 Q96,500 110,508 Q150,512 170,500Z" fill="#3fb02a" stroke="{INK}" stroke-width="5" opacity="0.95"/>'
             f'<path d="M462,486 Q498,494 488,506 Q450,512 432,500Z" fill="#3fb02a" stroke="{INK}" stroke-width="5" opacity="0.95"/>')
    # jelly body
    b.append(f'<path d="{body}" fill="url(#jel)" stroke="{INK}" stroke-width="10"/>')
    inner = ['<g clip-path="url(#jc)">']
    inner.append('<ellipse cx="300" cy="380" rx="150" ry="120" fill="url(#core)"/>')
    # flutes: vertical bulges
    for x, w in [(180, 30), (240, 36), (300, 40), (360, 36), (420, 30)]:
        inner.append(f'<path d="M{x},150 Q{x + (x - 300) * 0.25},330 {x + (x - 300) * 0.35},520" stroke="#0c5a10" stroke-width="5" fill="none" opacity="0.55"/>')
        inner.append(f'<path d="M{x + 10},150 Q{x + 10 + (x - 300) * 0.25},330 {x + 10 + (x - 300) * 0.35},520" stroke="#d8ff9a" stroke-width="4" fill="none" opacity="0.35"/>')
    # trapped bubbles
    rnd = random.Random(9)
    for _ in range(16):
        x, y, r = rnd.uniform(170, 430), rnd.uniform(200, 470), rnd.uniform(4, 12)
        inner.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r:.1f}" fill="#e6ffc0" opacity="0.25" stroke="#f0ffd8" stroke-width="2" stroke-opacity="0.6"/>')
    # a trapped spoon, a little spooky
    inner.append('<g transform="translate(392,420) rotate(-35)" opacity="0.5">'
                 '<ellipse cx="0" cy="0" rx="16" ry="24" fill="#c8d0c0"/><rect x="-4" y="20" width="8" height="70" rx="4" fill="#c8d0c0"/></g>')
    # big specular streaks
    inner.append('<path d="M222,190 Q200,250 198,330" stroke="#fff" stroke-width="16" stroke-linecap="round" opacity="0.55" fill="none"/>'
                 '<path d="M206,360 Q204,380 208,396" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity="0.45" fill="none"/>'
                 '<path d="M380,180 Q410,220 420,270" stroke="#f4ffe0" stroke-width="8" stroke-linecap="round" opacity="0.35" fill="none"/>')
    inner.append('</g>')
    b.extend(inner)
    # face
    for x in (250, 352):
        b.append(f'<circle cx="{x}" cy="290" r="44" fill="url(#eyeGlow)"/>'
                 f'<ellipse cx="{x}" cy="290" rx="27" ry="31" fill="#062a06" stroke="{INK}" stroke-width="6"/>'
                 f'<circle cx="{x + (5 if x < 300 else -5)}" cy="296" r="10" fill="#e8ff4a"/>'
                 f'<circle cx="{x + (5 if x < 300 else -5)}" cy="296" r="4" fill="#fffff0"/>')
    b.append(f'<path d="M220,252 L282,268 M380,252 L318,268" stroke="{INK}" stroke-width="12" stroke-linecap="round"/>')
    mouth = "M206,350 Q300,446 394,350 Q300,392 206,350 Z"
    b.append(f'<path d="{mouth}" fill="#041a04" stroke="{INK}" stroke-width="8" stroke-linejoin="round"/>')
    teeth = []
    for i, x in enumerate(range(236, 370, 26)):
        teeth.append(f'<path d="M{x},{366 + abs(300 - x) * -0.12:.0f} L{x + 12},{386 + abs(300 - x) * -0.18:.0f} L{x + 22},{368 + abs(300 - x) * -0.12:.0f}Z" fill="#d8f0b0"/>')
    b.extend(teeth)
    # cherry on top
    b.append(f'<path d="M300,136 Q306,96 336,76" stroke="{INK}" stroke-width="12" fill="none" stroke-linecap="round"/>'
             f'<path d="M300,136 Q306,96 336,76" stroke="#5a3a14" stroke-width="5" fill="none" stroke-linecap="round"/>'
             f'<circle cx="296" cy="140" r="28" fill="url(#cherry)" stroke="{INK}" stroke-width="8"/>'
             f'<ellipse cx="286" cy="130" rx="8" ry="5" fill="#fff" opacity="0.8"/>')
    write("enemy_jelly_wobbler.svg", svg(S, S, f'<g filter="url(#grain)">{"".join(b)}</g>', defs))


if __name__ == "__main__":
    muffin()
    tart()
    jelly()
