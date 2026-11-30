"""Act 1 combat background: the Welcoming Hall at night.

A dark gothic dining hall: a tall red stained-glass window, stone pillars,
long feast tables with candles, floating candles and warm haze. The centre
is left darker with a pool of light where the enemy stands.
"""
import math
import random
from common import svg, write, lin, rad, grain, blur, INK

W, H = 780, 1688


def lancet(cx, top, w, h):
    """Pointed gothic arch window outline."""
    x0, x1 = cx - w / 2, cx + w / 2
    spring = top + w * 0.75
    return (f"M{x0},{top + h} L{x0},{spring} "
            f"Q{x0},{top + w * 0.12} {cx},{top} Q{x1},{top + w * 0.12} {x1},{spring} L{x1},{top + h} Z")


def window(cx, top, w, h, gid, seed):
    rnd = random.Random(seed)
    out = [f'<path d="{lancet(cx, top, w, h)}" fill="url(#{gid})"/>']
    # leaded glass: diamond lattice clipped to the window
    cid = f"clip{seed}"
    lattice = []
    step = w / 5
    for i in range(-12, 14):
        x = cx - w + i * step
        lattice.append(f"M{x},{top} L{x + h},{top + h}")
        lattice.append(f"M{x + h},{top} L{x},{top + h}")
    # a few brighter panes
    panes = []
    for _ in range(14):
        px = cx + rnd.uniform(-w / 2, w / 2)
        py = top + rnd.uniform(w * 0.4, h)
        col = rnd.choice(["#ffb347", "#ff6a2a", "#ffd27a", "#d9301c"])
        panes.append(f'<rect x="{px - step / 2:.0f}" y="{py - step / 2:.0f}" width="{step:.0f}" height="{step:.0f}" '
                     f'transform="rotate(45 {px:.0f} {py:.0f})" fill="{col}" opacity="{rnd.uniform(0.15, 0.45):.2f}"/>')
    out.append(f'<clipPath id="{cid}"><path d="{lancet(cx, top, w, h)}"/></clipPath>')
    out.append(f'<g clip-path="url(#{cid})">{"".join(panes)}'
               f'<path d="{" ".join(lattice)}" stroke="#2a0a06" stroke-width="3.5" opacity="0.9"/>'
               # central rose tracery
               f'<circle cx="{cx}" cy="{top + w * 0.55}" r="{w * 0.28}" fill="none" stroke="#2a0a06" stroke-width="9"/>'
               f'<circle cx="{cx}" cy="{top + w * 0.55}" r="{w * 0.12}" fill="#ffd9a0" opacity="0.55"/>'
               f'<path d="M{cx},{top + w * 0.55 - w * 0.28} L{cx},{top + h}" stroke="#2a0a06" stroke-width="10"/>'
               f'<path d="M{cx - w / 2},{top + h * 0.62} L{cx + w / 2},{top + h * 0.62}" stroke="#2a0a06" stroke-width="8"/>'
               "</g>")
    out.append(f'<path d="{lancet(cx, top, w, h)}" fill="none" stroke="#1a0d09" stroke-width="16"/>')
    out.append(f'<path d="{lancet(cx, top, w + 34, h + 20)}" fill="none" stroke="#2b1912" stroke-width="18" transform="translate(0,-10)"/>')
    return "".join(out)


def candle(x, y, s, flicker=0.0):
    """Candle with flame and glow; s = scale."""
    h = 46 * s
    w = 12 * s
    return (
        f'<ellipse cx="{x}" cy="{y - h - 10 * s}" rx="{46 * s}" ry="{52 * s}" fill="url(#candleGlow)" opacity="{0.75 + flicker:.2f}"/>'
        f'<rect x="{x - w / 2}" y="{y - h}" width="{w}" height="{h}" rx="{2 * s}" fill="url(#wax)" stroke="{INK}" stroke-width="{1.6 * s}"/>'
        f'<path d="M{x},{y - h - 22 * s} Q{x + 7 * s},{y - h - 8 * s} {x},{y - h - 1 * s} Q{x - 7 * s},{y - h - 8 * s} {x},{y - h - 22 * s}Z" fill="#ffd36b"/>'
        f'<path d="M{x},{y - h - 14 * s} Q{x + 3 * s},{y - h - 6 * s} {x},{y - h - 2 * s} Q{x - 3 * s},{y - h - 6 * s} {x},{y - h - 14 * s}Z" fill="#fff6d8"/>'
    )


def pillar(x, w):
    return (
        f'<rect x="{x}" y="0" width="{w}" height="{H}" fill="url(#pillar)"/>'
        f'<rect x="{x + w * 0.62}" y="0" width="{w * 0.07}" height="{H}" fill="#a04a26" opacity="0.35"/>'
        f'<rect x="{x - 10}" y="1040" width="{w + 20}" height="40" fill="#1a0e0a" stroke="{INK}" stroke-width="3"/>'
        f'<rect x="{x - 4}" y="300" width="{w + 8}" height="26" fill="#1f120c" stroke="{INK}" stroke-width="3"/>'
    )


def table(x0, x1, y, depth, side):
    """A long feast table receding toward the back of the hall."""
    t = []
    # tabletop as a trapezoid
    near, far = (x0, x1)
    top_y, bot_y = y - depth, y
    if side < 0:
        d = f"M{near - 40},{bot_y} L{near + 150},{bot_y} L{far + 30},{top_y} L{far - 10},{top_y} Z"
    else:
        d = f"M{near + 40},{bot_y} L{near - 150},{bot_y} L{far - 30},{top_y} L{far + 10},{top_y} Z"
    t.append(f'<path d="{d}" fill="url(#tableTop)" stroke="{INK}" stroke-width="4"/>')
    # front skirt
    if side < 0:
        t.append(f'<path d="M{near - 40},{bot_y} L{near + 150},{bot_y} L{near + 150},{bot_y + 70} L{near - 40},{bot_y + 70}Z" fill="#1c0f0a" stroke="{INK}" stroke-width="4"/>')
    else:
        t.append(f'<path d="M{near + 40},{bot_y} L{near - 150},{bot_y} L{near - 150},{bot_y + 70} L{near + 40},{bot_y + 70}Z" fill="#1c0f0a" stroke="{INK}" stroke-width="4"/>')
    # candles and plates along it
    for i in range(6):
        f = i / 5
        cx = (near + side * -55) * (1 - f) + far * f
        cy = bot_y * (1 - f) + top_y * f
        s = 1.35 * (1 - f) + 0.45 * f
        t.append(f'<ellipse cx="{cx + side * -30 * s}" cy="{cy - 6 * s}" rx="{20 * s}" ry="{6 * s}" fill="#5a3a24" stroke="{INK}" stroke-width="{2 * s}"/>')
        t.append(candle(cx, cy - 8 * s, s, flicker=-0.1 * f))
    return "".join(t)


def main():
    rnd = random.Random(7)
    defs = "".join([
        lin("sky", [(0, "#140806"), (0.35, "#2b0f0a"), (0.62, "#3b1a10"), (1, "#0a0504")]),
        lin("glass", [(0, "#ffcf7a"), (0.35, "#ff6a2a"), (0.75, "#b3180e"), (1, "#5a0806")]),
        lin("glass2", [(0, "#ff9a4a"), (0.5, "#c32a12"), (1, "#4a0705")]),
        lin("pillar", [(0, "#0c0605"), (0.55, "#2a1710"), (0.7, "#3a2016"), (1, "#0c0605")], 0, 0, 1, 0),
        lin("tableTop", [(0, "#3a2214"), (1, "#5c3420")]),
        lin("wax", [(0, "#f3e2c0"), (1, "#a88a62")], 0, 0, 1, 0),
        lin("floor", [(0, "#1b0d08"), (0.4, "#2e170e"), (1, "#0b0504")]),
        rad("candleGlow", [(0, "#ffd27a", 0.9), (0.3, "#ff9a3a", 0.35), (1, "#ff6a00", 0)]),
        rad("winGlow", [(0, "#ff5a1e", 0.55), (0.5, "#a3200c", 0.22), (1, "#300000", 0)]),
        rad("spot", [(0, "#ffb060", 0.42), (0.45, "#a84a1e", 0.16), (1, "#200800", 0)]),
        rad("vignette", [(0, "#000", 0), (0.62, "#000", 0.15), (1, "#000", 0.88)], 0.5, 0.42, 0.75),
        rad("haze", [(0, "#ff8a4a", 0.22), (1, "#ff8a4a", 0)]),
        grain("grain", 0.16, 1.1, 5),
        blur("soft", 18),
        blur("soft2", 6),
    ])
    b = [f'<rect width="{W}" height="{H}" fill="url(#sky)"/>']
    # window glow and windows
    b.append(f'<ellipse cx="{W / 2}" cy="420" rx="520" ry="560" fill="url(#winGlow)"/>')
    b.append(window(W / 2, 150, 250, 560, "glass", 1))
    b.append(window(105, 300, 130, 380, "glass2", 2))
    b.append(window(W - 105, 300, 130, 380, "glass2", 3))
    # light shafts from the window
    shafts = []
    for i, (dx, op) in enumerate([(-120, 0.10), (-40, 0.14), (60, 0.12), (140, 0.08)]):
        shafts.append(f'<path d="M{W / 2 + dx - 30},{380} L{W / 2 + dx + 30},{380} L{W / 2 + dx * 2.6 + 140},{1250} L{W / 2 + dx * 2.6 - 140},{1250}Z" '
                      f'fill="#ff9a5a" opacity="{op}"/>')
    b.append(f'<g filter="url(#soft)">{"".join(shafts)}</g>')
    # pillars
    b.append(pillar(-20, 90))
    b.append(pillar(W - 70, 90))
    b.append(pillar(205, 40))
    b.append(pillar(W - 245, 40))
    # back wall line and floor
    b.append(f'<rect x="0" y="930" width="{W}" height="{H - 930}" fill="url(#floor)"/>')
    floor_lines = []
    vx, vy = W / 2, 760
    for i in range(-9, 10):
        x = W / 2 + i * 140
        floor_lines.append(f"M{vx + (x - vx) * 0.16},{930} L{x},{H}")
    for j in range(9):
        y = 930 + (H - 930) * ((j / 8) ** 1.8)
        floor_lines.append(f"M0,{y:.0f} L{W},{y:.0f}")
    b.append(f'<path d="{" ".join(floor_lines)}" stroke="#090403" stroke-width="3" opacity="0.65"/>')
    b.append(f'<rect x="0" y="926" width="{W}" height="8" fill="#0a0504"/>')
    # pool of light where the enemy stands
    b.append(f'<ellipse cx="{W / 2}" cy="1060" rx="360" ry="140" fill="url(#spot)"/>')
    # feast tables on both sides
    b.append(table(60, 300, 1160, 230, -1))
    b.append(table(W - 60, W - 300, 1160, 230, 1))
    # floating candles
    for _ in range(16):
        x = rnd.uniform(30, W - 30)
        y = rnd.uniform(90, 760)
        if abs(x - W / 2) < 150 and 150 < y < 700:
            continue
        b.append(candle(x, y, rnd.uniform(0.45, 0.85)))
    # haze and dust motes
    for _ in range(7):
        b.append(f'<ellipse cx="{rnd.uniform(0, W):.0f}" cy="{rnd.uniform(600, 1300):.0f}" rx="{rnd.uniform(160, 300):.0f}" '
                 f'ry="{rnd.uniform(50, 90):.0f}" fill="url(#haze)"/>')
    motes = "".join(f'<circle cx="{rnd.uniform(0, W):.0f}" cy="{rnd.uniform(200, 1200):.0f}" r="{rnd.uniform(1, 2.6):.1f}" '
                    f'fill="#ffd9a0" opacity="{rnd.uniform(0.2, 0.7):.2f}"/>' for _ in range(70))
    b.append(motes)
    # bottom darkening for the hand area, vignette, grain
    b.append(f'<rect x="0" y="1150" width="{W}" height="{H - 1150}" fill="url(#bottomFade)"/>')
    defs += lin("bottomFade", [(0, "#000", 0), (1, "#000", 0.85)])
    b.append(f'<rect width="{W}" height="{H}" fill="url(#vignette)"/>')
    body = f'<g filter="url(#grain)">{"".join(b)}</g>'
    write("bg_act1.svg", svg(W, H, body, defs))


if __name__ == "__main__":
    main()
