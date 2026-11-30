"""Comic motifs drawn in a local box of about -100..100, centred on 0,0.
Each motif is a function (doc, P, rnd) -> svg string, where P is a palette
dict with m (main), d (dark), l (light), w (white-ish).
"""
import math

from kit import (INK, SW, burst_pts, circle, ellipse, line, path, poly, rect, sparkle, star_pts)


def cel(doc, shape, P, angle=-18, cut=8, hl=None):
    """shape(fill, sw) -> svg. Base colour, dark lower-right half, highlight, ink."""
    out = shape(P["m"], 0)
    cid = doc.clip(shape("#000", 0))
    a = math.radians(angle)
    # half plane below the line through (0,cut) with given angle
    pts = [(-300, cut - math.tan(a) * -300), (300, cut - math.tan(a) * 300), (300, 300), (-300, 300)]
    out += '<g clip-path="%s">%s</g>' % (cid, poly(pts, P["d"], 0))
    if hl:
        out += '<g clip-path="%s">%s</g>' % (cid, hl)
    out += shape("none", SW)
    return out


def hl_ellipse(x, y, rx, ry, rot=-30, op=0.55):
    return '<ellipse cx="%s" cy="%s" rx="%s" ry="%s" fill="#ffffff" opacity="%s" transform="rotate(%s %s %s)"/>' % (x, y, rx, ry, op, rot, x, y)


# ---------------------------------------------------------------- motifs
def bolt(doc, P, rnd):
    pts = [(-20, -95), (45, -95), (10, -20), (55, -20), (-35, 100), (-5, 10), (-50, 10)]
    shape = lambda f, sw: poly(pts, f, sw)
    return cel(doc, shape, {"m": "#ffe14d", "d": "#f2a20c", "l": "", "w": ""}, -60, -5, hl_ellipse(5, -60, 12, 30, 25))


def shield(doc, P, rnd):
    d = "M0,-90 C40,-70 70,-72 80,-70 C82,10 55,65 0,95 C-55,65 -82,10 -80,-70 C-70,-72 -40,-70 0,-90 Z"
    shape = lambda f, sw: path(d, f, sw)
    out = cel(doc, shape, P, -20, 0, hl_ellipse(-35, -40, 14, 34, 20))
    out += path("M0,-62 C25,-50 45,-50 55,-48 C55,5 38,45 0,68 C-38,45 -55,5 -55,-48 C-45,-50 -25,-50 0,-62 Z", "none", 4)
    out += poly(star_pts(0, 0, 26, 11), P["w"], 4)
    return out


def bubble(doc, P, rnd):
    out = circle(0, 0, 85, "#bfe8ff", 6, 'opacity="0.85"')
    out += '<path d="M-55,-30 A65,65 0 0 1 -10,-70" fill="none" stroke="#ffffff" stroke-width="12" stroke-linecap="round"/>'
    out += circle(40, 45, 10, "#ffffff", 0, 'opacity="0.9"')
    out += '<path d="M35,-70 A80,80 0 0 1 80,10" fill="none" stroke="#ff8ae0" stroke-width="6" stroke-linecap="round" opacity="0.7"/>'
    return out


def book(doc, P, rnd):
    out = ""
    out += poly([(-90, -40), (0, -60), (0, 70), (-90, 55)], P["m"], SW)
    out += poly([(90, -40), (0, -60), (0, 70), (90, 55)], P["d"], SW)
    out += poly([(-80, -48), (-2, -66), (-2, 56), (-80, 44)], "#fff6dc", 4)
    out += poly([(80, -48), (2, -66), (2, 56), (80, 44)], "#f0e2bc", 4)
    for i in range(4):
        y = -40 + i * 20
        out += line(-68, y, -14, y - 10, "#555", 3)
        out += line(14, y - 10, 68, y, "#555", 3)
    return out


def books(doc, P, rnd):
    out = ""
    cols = [P["m"], "#3a7bd5", "#e8343a", "#3fbf5f", "#f2b01e"]
    y = 70
    for i in range(4):
        w = 150 - i * 18 + rnd.randint(-10, 10)
        x = -w / 2 + rnd.randint(-12, 12)
        out += rect(x, y - 30, w, 30, cols[i % len(cols)], SW, 4)
        out += line(x + 10, y - 15, x + w - 10, y - 15, "#ffffff", 3, 'opacity="0.6"')
        y -= 34
    return out


def cup(doc, P, rnd):
    body = lambda f, sw: path("M-70,-30 L70,-30 C70,40 40,70 0,70 C-40,70 -70,40 -70,-30 Z", f, sw)
    out = path("M65,-10 C110,-15 110,40 55,40", "none", 12)
    out += path("M65,-10 C110,-15 110,40 55,40", "none", 6, 'stroke="%s"' % P["w"]).replace('stroke="%s"' % INK, "", 1) if False else ""
    out += cel(doc, body, P, -10, 10, hl_ellipse(-40, 0, 10, 25, 10))
    out += ellipse(0, -30, 70, 14, P["l"], SW)
    out += ellipse(0, 80, 95, 14, "#ffffff", SW)
    for i in range(3):
        x = -30 + i * 30
        out += path("M%d,-50 C%d,-70 %d,-80 %d,-100" % (x, x + 15, x - 15, x), "none", 5, 'opacity="0.7"')
    return out


def star(doc, P, rnd):
    pts = star_pts(0, 0, 92, 40)
    shape = lambda f, sw: poly(pts, f, sw)
    return cel(doc, shape, {"m": "#ffe14d", "d": "#f2a20c"}, -15, 0, hl_ellipse(-20, -30, 10, 22, 30))


def flame(doc, P, rnd, col=None):
    c = col or "#ff7a1a"
    d = "M0,95 C-60,95 -80,40 -55,-5 C-45,-25 -40,-45 -20,-95 C-10,-55 10,-55 20,-30 C30,-50 35,-60 30,-80 C70,-40 75,40 45,75 C35,88 20,95 0,95 Z"
    shape = lambda f, sw: path(d, f, sw)
    out = cel(doc, shape, {"m": c, "d": "#d6203c" if col is None else "#1d3c8f"}, 20, 30)
    out += path("M0,85 C-30,85 -40,50 -25,25 C-15,10 -5,-5 0,-25 C15,10 30,30 25,55 C20,75 10,85 0,85 Z", "#ffe14d" if col is None else "#e8f4ff", 0)
    return out


def blue_flame(doc, P, rnd):
    return flame(doc, P, rnd, "#4fa8ff")


def snake(doc, P, rnd):
    d = "M-90,60 C-60,100 -10,90 0,60 C10,30 -40,10 -30,-20 C-20,-50 30,-55 50,-40"
    out = path(d, "none", 34)
    out += path(d, "none", 24, 'stroke="%s"' % P["m"]).replace('stroke="%s" ' % INK, "", 1)
    for i in range(7):
        t = i / 7
        out += circle(-80 + t * 120, 55 - t * 90 + (20 if 0.2 < t < 0.5 else 0), 3, P["d"], 0)
    head = lambda f, sw: path("M35,-60 C60,-80 100,-60 95,-35 C90,-15 55,-15 40,-25 C30,-35 28,-50 35,-60 Z", f, sw)
    out += cel(doc, head, P, 0, -35)
    out += circle(68, -52, 7, "#ffe14d", 3) + circle(69, -52, 3, INK, 0)
    out += path("M95,-35 L112,-30 M112,-30 L120,-38 M112,-30 L120,-22", "none", 3, 'stroke="#e8343a"').replace('stroke="%s" ' % INK, "", 1)
    return out


def claws(doc, P, rnd):
    out = ""
    for i in range(3):
        x = -45 + i * 45
        d = "M%d,-90 C%d,-30 %d,30 %d,90 C%d,30 %d,-30 %d,-90 Z" % (x - 25, x - 10, x - 5, x + 10, x + 10, x + 5, x - 5)
        out += path(d, P["l"] if i != 1 else "#ffe14d", SW)
    return out


def feather(doc, P, rnd):
    d = "M-70,90 C-60,20 -20,-60 60,-95 C70,-40 40,40 -70,90 Z"
    shape = lambda f, sw: path(d, f, sw)
    out = cel(doc, shape, P, -50, -10)
    out += path("M-80,100 C-40,30 10,-40 60,-95", "none", 5)
    for i in range(5):
        t = 0.2 + i * 0.14
        x, y = -70 + t * 130, 90 - t * 185
        out += line(x, y, x + 25, y + 5, INK, 3)
    return out


def eye(doc, P, rnd):
    out = path("M-95,0 C-50,-65 50,-65 95,0 C50,65 -50,65 -95,0 Z", "#ffffff", SW)
    out += circle(0, 0, 40, P["m"], SW)
    out += circle(0, 0, 18, INK, 0)
    out += circle(-12, -12, 9, "#ffffff", 0)
    for i in range(7):
        a = math.radians(200 + i * 20)
        out += line(math.cos(a) * 85, math.sin(a) * 60 - 10, math.cos(a) * 105, math.sin(a) * 80 - 15, INK, 5)
    return out


def moon(doc, P, rnd):
    d = "M30,-85 C-40,-90 -90,-30 -80,30 C-70,85 -10,105 40,80 C-10,70 -40,30 -35,-10 C-30,-50 0,-75 30,-85 Z"
    shape = lambda f, sw: path(d, f, sw)
    out = cel(doc, shape, {"m": "#f7f1c8", "d": "#c9be86"}, 30, 30)
    out += sparkle(50, -30, 16, "#ffffff") + sparkle(70, 40, 10, "#ffe14d")
    return out


def snowflake(doc, P, rnd):
    out = ""
    for i in range(6):
        a = math.radians(i * 60)
        x, y = math.cos(a) * 90, math.sin(a) * 90
        out += line(0, 0, x, y, INK, 14)
        out += line(0, 0, x, y, "#bfe8ff", 7)
        for k in (0.5, 0.75):
            bx, by = math.cos(a) * 90 * k, math.sin(a) * 90 * k
            for s in (-1, 1):
                b = a + s * math.radians(40)
                out += line(bx, by, bx + math.cos(b) * 22, by + math.sin(b) * 22, INK, 10)
                out += line(bx, by, bx + math.cos(b) * 22, by + math.sin(b) * 22, "#e8f8ff", 4)
    out += circle(0, 0, 16, "#e8f8ff", SW)
    return out


def ice_block(doc, P, rnd):
    shape = lambda f, sw: poly([(-80, -60), (60, -85), (90, 50), (-60, 85)], f, sw)
    out = cel(doc, shape, {"m": "#bfe8ff", "d": "#7fb9ff"}, -20, 0, hl_ellipse(-30, -40, 12, 40, 60, 0.8))
    out += line(-40, -50, -20, 40, "#ffffff", 5, 'opacity="0.8"')
    return out


def mushroom(doc, P, rnd):
    out = path("M-25,10 C-30,60 -35,80 -40,95 L40,95 C35,80 30,60 25,10 Z", "#fff1d6", SW)
    cap = lambda f, sw: path("M-95,15 C-95,-60 -40,-95 0,-95 C40,-95 95,-60 95,15 C40,30 -40,30 -95,15 Z", f, sw)
    out += cel(doc, cap, {"m": "#e8343a" if P["m"] != "#3fbf5f" else "#7bd64a", "d": "#a4161a"}, 10, 0)
    for (x, y, r) in [(-45, -40, 14), (10, -65, 12), (50, -20, 16), (-10, -15, 9)]:
        out += circle(x, y, r, "#ffffff", 3)
    return out


def leaf(doc, P, rnd, col="#3fbf5f"):
    d = "M-80,80 C-90,-10 -20,-90 85,-85 C90,10 20,90 -80,80 Z"
    shape = lambda f, sw: path(d, f, sw)
    out = cel(doc, shape, {"m": col, "d": shade_(col)}, -40, 0)
    out += path("M-80,80 C-30,20 20,-30 85,-85", "none", 4)
    return out


def shade_(c):
    from kit import shade
    return shade(c, -0.35)


def thorns(doc, P, rnd):
    d = "M-95,60 C-50,0 0,40 40,-10 C60,-35 80,-60 95,-70"
    out = path(d, "none", 22) + path(d, "none", 14, 'stroke="#6b8e23"').replace('stroke="%s" ' % INK, "", 1)
    for i in range(7):
        t = i / 7
        x = -90 + t * 180
        y = 55 - t * 125 + math.sin(t * 6) * 15
        s = 1 if i % 2 else -1
        out += poly([(x - 8, y), (x + 8, y), (x + s * 4, y - s * 30)], "#a4161a" if i % 3 == 0 else "#6b8e23", 3)
    for (x, y) in [(-40, 30), (30, -20)]:
        out += circle(x, y - 25, 12, "#ff7ab8", 3)
    return out


def heart(doc, P, rnd):
    d = "M0,85 C-50,45 -95,15 -90,-30 C-85,-75 -30,-85 0,-45 C30,-85 85,-75 90,-30 C95,15 50,45 0,85 Z"
    shape = lambda f, sw: path(d, f, sw)
    return cel(doc, shape, {"m": "#e8343a", "d": "#a4161a"}, -20, 10, hl_ellipse(-45, -40, 12, 24, 30))


def coin(doc, P, rnd):
    out = ""
    for (x, y, k) in [(-40, 40, 0.8), (40, 30, 0.85), (0, -10, 1.0)]:
        out += ellipse(x, y + 12 * k, 60 * k, 22 * k, "#c98a0c", SW)
        out += ellipse(x, y, 60 * k, 22 * k, "#ffd24d", SW)
        out += ellipse(x, y, 35 * k, 11 * k, "none", 3)
    return out


def scroll(doc, P, rnd):
    out = rect(-70, -70, 140, 140, "#fff1d0", SW, 6)
    out += ellipse(-70, 0, 14, 75, "#e8d2a0", SW)
    out += ellipse(70, 0, 14, 75, "#e8d2a0", SW)
    for i in range(5):
        out += line(-45, -45 + i * 22, 45, -45 + i * 22, "#8a6a3a", 4)
    out += circle(30, 50, 14, "#e8343a", 3)
    return out


def dice(doc, P, rnd):
    out = poly([(-70, -40), (0, -75), (70, -40), (0, -5)], "#ffffff", SW)
    out += poly([(-70, -40), (0, -5), (0, 85), (-70, 50)], "#e6e6e6", SW)
    out += poly([(70, -40), (0, -5), (0, 85), (70, 50)], "#bdbdbd", SW)
    for (x, y) in [(0, -40), (-45, 0), (-25, 40), (45, -5), (25, 20), (45, 45)]:
        out += ellipse(x, y, 7, 6, "#e8343a", 0)
    return out


def fist(doc, P, rnd):
    out = rect(-60, -40, 120, 90, "#f2c49b", SW, 30)
    for i in range(4):
        out += rect(-58 + i * 29, -60, 30, 40, "#f2c49b", SW, 14)
    out += rect(-20, 40, 40, 50, P["m"], SW, 6)
    out += path("M-60,0 C-40,10 -20,10 0,0", "none", 4)
    return out


def wand_m(doc, P, rnd, wood="#8a5a2b", core="#ffe14d"):
    out = path("M-80,80 L55,-55", "none", 22)
    out += path("M-80,80 L55,-55", "none", 13, 'stroke="%s"' % wood).replace('stroke="%s" ' % INK, "", 1)
    out += path("M-80,80 L-45,45", "none", 13, 'stroke="%s"' % shade_(wood)).replace('stroke="%s" ' % INK, "", 1)
    out += poly(star_pts(65, -65, 40, 14, 6), core, 4)
    out += sparkle(20, -85, 12) + sparkle(90, -10, 9)
    return out


def badger(doc, P, rnd):
    out = ellipse(0, 10, 85, 75, "#f4f4f4", SW)
    out += path("M-30,-60 C-20,0 -15,60 0,85 C15,60 20,0 30,-60 Z", INK, 0)
    out += path("M-85,10 C-70,-50 -50,-60 -35,-62 C-45,-20 -55,30 -70,55 Z", INK, 0)
    out += path("M85,10 C70,-50 50,-60 35,-62 C45,-20 55,30 70,55 Z", INK, 0)
    out += circle(-48, 5, 9, "#ffffff", 0) + circle(48, 5, 9, "#ffffff", 0)
    out += ellipse(0, 65, 16, 11, INK, 0)
    out += circle(-60, -60, 18, "#f4f4f4", SW) + circle(60, -60, 18, "#f4f4f4", SW)
    out += ellipse(0, 10, 85, 75, "none", SW)
    return out


def raven(doc, P, rnd):
    body = lambda f, sw: path("M-90,40 C-60,-10 -20,-40 20,-45 C50,-48 70,-30 75,-10 L105,0 L75,10 C70,40 30,70 -20,70 C-50,70 -75,60 -90,40 Z", f, sw)
    out = cel(doc, body, {"m": "#24305e", "d": "#111633"}, -10, 20)
    out += path("M-40,0 C-10,-60 40,-70 60,-90 C40,-40 20,0 -40,20 Z", "#1a2448", SW)
    out += circle(50, -18, 8, "#ffe14d", 3) + circle(51, -18, 3, INK, 0)
    return out


def griffin(doc, P, rnd):
    head = lambda f, sw: path("M-70,90 C-80,20 -60,-50 0,-75 C40,-90 80,-70 85,-40 L110,-20 L80,-5 C80,30 40,60 20,90 Z", f, sw)
    out = cel(doc, head, {"m": "#ffc72c", "d": "#c98a0c"}, -10, 10)
    out += poly([(80, -40), (115, -18), (80, -5)], "#f2a20c", SW)
    out += circle(40, -40, 9, "#ffffff", 3) + circle(42, -40, 4, INK, 0)
    for i in range(3):
        out += path("M%d,%d C%d,%d %d,%d %d,%d" % (-60 + i * 15, -40 + i * 25, -90, -60 + i * 25, -100, -30 + i * 25, -75, -10 + i * 25), "#ffe28a", 4)
    return out


def bottle(doc, P, rnd, liquid="#e8343a", shape_kind=0):
    if shape_kind == 1:
        body = "M-20,-50 L-20,-20 C-75,-10 -85,80 0,85 C85,80 75,-10 20,-20 L20,-50 Z"
    elif shape_kind == 2:
        body = "M-20,-50 L-20,-25 L-60,40 C-70,70 -50,85 0,85 C50,85 70,70 60,40 L20,-25 L20,-50 Z"
    else:
        body = "M-20,-50 L-20,-25 C-60,-20 -70,10 -65,50 C-60,80 60,80 65,50 C70,10 60,-20 20,-25 L20,-50 Z"
    shape = lambda f, sw: path(body, f, sw)
    out = shape("#e8f6ff", SW)
    cid = doc.clip(shape("#000", 0))
    out += '<g clip-path="%s">%s%s</g>' % (cid, rect(-100, 5, 200, 100, liquid, 0), '')
    out += '<g clip-path="%s">%s</g>' % (cid, ellipse(-30, 20, 10, 35, "#ffffff", 0, 'opacity="0.6"'))
    out += shape("none", SW)
    out += rect(-26, -70, 52, 24, "#a5713a", SW, 4)
    for (x, y, r) in [(-15, 40, 6), (20, 55, 4), (5, 25, 5)]:
        out += circle(x, y, r, "#ffffff", 2, 'opacity="0.8"')
    return out


def web(doc, P, rnd):
    out = ""
    for i in range(8):
        a = math.radians(i * 45)
        out += line(0, 0, math.cos(a) * 100, math.sin(a) * 100, "#f0f0f0", 4)
    for r in (25, 50, 75, 98):
        pts = [(math.cos(math.radians(i * 45)) * r, math.sin(math.radians(i * 45)) * r) for i in range(8)]
        d = "M" + " L".join("%.1f,%.1f" % p for p in pts) + " Z"
        out += '<path d="%s" fill="none" stroke="#f0f0f0" stroke-width="4"/>' % d
    return out


def ink_splat(doc, P, rnd):
    pts = burst_pts(0, 0, 95, 50, 11, rnd)
    out = poly(pts, "#1b1030", SW)
    for i in range(6):
        a = rnd.uniform(0, 6.28)
        out += circle(math.cos(a) * 110, math.sin(a) * 85, rnd.uniform(6, 14), "#1b1030", 3)
    out += ellipse(-20, -25, 18, 10, "#5a4a8a", 0, 'opacity="0.8"')
    return out


def bell(doc, P, rnd):
    shape = lambda f, sw: path("M-70,60 C-60,40 -60,-10 -50,-40 C-40,-70 40,-70 50,-40 C60,-10 60,40 70,60 Z", f, sw)
    out = cel(doc, shape, {"m": "#ffd24d", "d": "#c98a0c"}, -10, 10, hl_ellipse(-25, -20, 9, 30, 10))
    out += rect(-80, 55, 160, 16, "#ffd24d", SW, 8)
    out += circle(0, 85, 14, "#c98a0c", SW)
    out += circle(0, -75, 12, "none", SW)
    for s in (-1, 1):
        out += path("M%d,-30 C%d,-10 %d,10 %d,30" % (s * 85, s * 100, s * 100, s * 85), "none", 5)
    return out


def hourglass(doc, P, rnd):
    out = rect(-70, -95, 140, 18, "#8a5a2b", SW, 4) + rect(-70, 77, 140, 18, "#8a5a2b", SW, 4)
    out += path("M-55,-77 L55,-77 C55,-30 10,-10 10,0 C10,10 55,30 55,77 L-55,77 C-55,30 -10,10 -10,0 C-10,-10 -55,-30 -55,-77 Z", "#e8f6ff", SW)
    out += path("M-40,-60 L40,-60 C30,-35 5,-20 0,-10 C-5,-20 -30,-35 -40,-60 Z", "#ffd24d", 0)
    out += path("M-45,72 C-30,40 30,40 45,72 Z", "#ffd24d", 0) + line(0, -5, 0, 55, "#ffd24d", 4)
    return out


def quill(doc, P, rnd):
    out = feather(doc, {"m": "#ffffff", "d": "#cfd8e6"}, rnd)
    out += poly([(-70, 90), (-95, 100), (-80, 80)], INK, 3)
    out += path("M-95,100 C-80,90 -60,92 -50,100", "none", 4)
    return out


def banner(doc, P, rnd):
    out = rect(-80, -95, 10, 190, "#8a5a2b", SW, 4)
    shape = lambda f, sw: path("M-70,-85 L85,-85 L65,-40 L85,5 L-70,5 Z", f, sw)
    out += cel(doc, shape, P, -10, -30)
    out += poly(star_pts(0, -40, 26, 11), "#ffe14d", 4)
    out += circle(-75, -100, 10, "#ffe14d", SW)
    return out


def sun(doc, P, rnd):
    out = poly(burst_pts(0, 0, 100, 62, 12, rnd), "#ffb21f", SW)
    out += circle(0, 0, 55, "#ffe14d", SW)
    out += path("M-25,-10 C-15,-20 -5,-20 0,-10", "none", 4) + path("M5,-10 C15,-20 25,-20 30,-10", "none", 4)
    out += path("M-20,15 C-5,30 15,30 25,15", "none", 4)
    return out


def comet(doc, P, rnd):
    out = ""
    for i, c in enumerate(["#4fa8ff", "#8fd3ff", "#ffffff"]):
        out += path("M%d,%d C-20,%d 0,%d 40,-40" % (-100, 70 - i * 15, 40 - i * 15, 0 - i * 10), "none", 18 - i * 5, 'stroke="%s" opacity="0.9"' % c).replace('stroke="%s" ' % INK, "", 1)
    out += circle(45, -45, 32, "#bfe8ff", SW) + circle(38, -52, 10, "#ffffff", 0)
    return out


def crown(doc, P, rnd):
    shape = lambda f, sw: poly([(-85, 60), (-90, -50), (-45, 0), (0, -75), (45, 0), (90, -50), (85, 60)], f, sw)
    out = cel(doc, shape, {"m": "#ffd24d", "d": "#c98a0c"}, -10, 20)
    for (x, c) in [(-45, "#e8343a"), (0, "#3fbf5f"), (45, "#2f7de1")]:
        out += circle(x, 30, 12, c, 4)
    return out


def chess(doc, P, rnd):
    out = rect(-60, 70, 120, 22, P["d"], SW, 4)
    out += path("M-45,70 L-30,0 L30,0 L45,70 Z", P["m"], SW)
    out += rect(-40, -10, 80, 14, P["m"], SW, 4)
    out += path("M-30,-10 C-40,-50 -20,-90 10,-90 C40,-85 45,-50 25,-30 C40,-20 35,-10 30,-10 Z", P["m"], SW)
    out += circle(5, -60, 6, INK, 0)
    return out


def hand(doc, P, rnd):
    out = path("M-50,95 L-55,0 C-60,-20 -40,-25 -35,-5 L-35,-70 C-35,-88 -12,-88 -12,-70 L-12,-85 C-12,-102 12,-102 12,-85 L12,-72 C12,-88 35,-88 35,-70 L35,-50 C35,-65 58,-65 58,-48 L58,40 C58,70 40,95 30,95 Z", "#f2c49b", SW)
    return out


def cookie(doc, P, rnd):
    pts = star_pts(0, 0, 90, 50)
    out = poly(pts, "#d9963f", SW)
    out += circle(70, -40, 35, "#3a3a3a", 0, 'opacity="0.0"')
    for (x, y) in [(-20, -20), (25, 5), (-5, 35), (30, -40)]:
        out += circle(x, y, 7, "#5a3311", 0)
    out += path("M45,-80 C65,-60 80,-50 85,-25", "none", 0)
    return out


def mirror(doc, P, rnd):
    out = rect(-12, 40, 24, 60, "#8a5a2b", SW, 6)
    out += ellipse(0, -20, 70, 80, "#ffd24d", SW)
    out += ellipse(0, -20, 55, 65, "#bfe8ff", SW)
    out += line(-30, -50, 0, -80, "#ffffff", 8) + line(-35, -20, 10, -70, "#ffffff", 5)
    return out


def explosion(doc, P, rnd):
    out = poly(burst_pts(0, 0, 100, 55, 12, rnd), "#ff3b3b", SW)
    out += poly(burst_pts(0, 0, 70, 38, 10, rnd), "#ffb21f", SW)
    out += poly(burst_pts(0, 0, 40, 22, 8, rnd), "#ffe14d", 4)
    return out


def firework(doc, P, rnd):
    out = ""
    for (cx, cy, c) in [(-40, -30, "#ff5fa2"), (45, -10, "#5fd0ff"), (0, 50, "#ffe14d")]:
        for i in range(10):
            a = math.radians(i * 36)
            out += line(cx + math.cos(a) * 12, cy + math.sin(a) * 12, cx + math.cos(a) * 45, cy + math.sin(a) * 45, c, 6)
        out += circle(cx, cy, 8, "#ffffff", 3)
    return out


def keyhole(doc, P, rnd):
    out = circle(0, 0, 95, "#ffd24d", SW)
    out += circle(0, -20, 26, INK, 0) + poly([(-18, -5), (18, -5), (30, 60), (-30, 60)], INK, 0)
    out += poly(star_pts(0, -20, 18, 7), "#8fd3ff", 0)
    return out


def acorn(doc, P, rnd):
    out = path("M-55,-10 C-60,50 -20,95 0,95 C20,95 60,50 55,-10 Z", "#c98a4b", SW)
    out += path("M-70,-10 C-70,-60 70,-60 70,-10 C40,5 -40,5 -70,-10 Z", "#8a5a2b", SW)
    out += rect(-6, -80, 12, 30, "#5a3311", SW, 4)
    out += hl_ellipse(-25, 30, 9, 25, 10)
    return out


def scarf(doc, P, rnd):
    out = path("M-90,-30 C-30,-60 30,-60 90,-30 L85,10 C30,-20 -30,-20 -85,10 Z", P["m"], SW)
    out += path("M20,-10 L60,90 L20,95 L0,0 Z", P["m"], SW)
    for i in range(3):
        out += line(28 + i * 10, 20 + i * 25, 52 + i * 3, 15 + i * 25, P["l"], 6)
    return out


def medal(doc, P, rnd):
    out = poly([(-40, -95), (-5, -95), (10, -20), (-25, -20)], "#e8343a", SW)
    out += poly([(40, -95), (5, -95), (-10, -20), (25, -20)], "#2f7de1", SW)
    out += circle(0, 30, 55, "#ffd24d", SW)
    out += poly(star_pts(0, 30, 32, 14), "#fff1a0", 4)
    return out


def crystal_ball(doc, P, rnd):
    out = path("M-60,70 L60,70 L45,95 L-45,95 Z", "#8a5a2b", SW)
    out += circle(0, 0, 75, doc.rad("#e8d8ff", P["m"], 0.35, 0.3, 0.8), SW)
    out += ellipse(-25, -30, 14, 24, "#ffffff", 0, 'opacity="0.8"')
    out += sparkle(15, 10, 16, "#ffffff")
    return out


def gem(doc, P, rnd):
    out = poly([(-70, -20), (-35, -70), (35, -70), (70, -20), (0, 85)], P["m"], SW)
    out += poly([(-35, -70), (0, -20), (35, -70)], P["l"], 3)
    out += poly([(-70, -20), (0, -20), (0, 85)], P["d"], 3)
    out += line(-70, -20, 70, -20, INK, 3)
    return out


def ring(doc, P, rnd):
    out = ellipse(0, 20, 70, 60, "none", 22) + ellipse(0, 20, 70, 60, "none", 13, 'stroke="#ffd24d"').replace('stroke="%s" ' % INK, "", 1)
    out += gem(doc, {"m": "#e8343a", "l": "#ff9a9a", "d": "#a4161a"}, rnd).replace("", "") if False else ""
    out += g_(gem(doc, {"m": "#e8343a", "l": "#ff9a9a", "d": "#a4161a"}, rnd), 0, -55, 0.45)
    return out


def g_(c, x, y, s, rot=0):
    return '<g transform="translate(%s %s) rotate(%s) scale(%s)">%s</g>' % (x, y, rot, s, c)


def horseshoe(doc, P, rnd):
    d = "M-60,90 L-75,-10 C-80,-70 80,-70 75,-10 L60,90 L30,90 L40,-10 C42,-35 -42,-35 -40,-10 L-30,90 Z"
    out = path(d, "#b0b8c4", SW)
    for (x, y) in [(-55, 50), (-60, 10), (55, 50), (60, 10)]:
        out += circle(x, y, 5, INK, 0)
    return out


def clover(doc, P, rnd):
    out = path("M0,20 C10,60 20,80 40,100", "none", 8)
    for a in (0, 90, 180, 270):
        out += g_(heart(doc, {"m": "#3fbf5f", "d": "#1a7a3c"}, rnd), math.cos(math.radians(a - 90)) * 42, math.sin(math.radians(a - 90)) * 42, 0.5, a + 180)
    return out


def egg(doc, P, rnd):
    shape = lambda f, sw: path("M0,-90 C55,-90 75,10 70,40 C65,80 35,95 0,95 C-35,95 -65,80 -70,40 C-75,10 -55,-90 0,-90 Z", f, sw)
    out = cel(doc, shape, {"m": "#ff9a3b", "d": "#d6203c"}, -10, 20, hl_ellipse(-25, -30, 10, 26, 10))
    out += path("M-60,0 L-30,-20 L0,5 L30,-20 L60,0", "none", 4)
    out += splatter(0, -20, 8, 60, "#ffe14d", rnd)
    return out


def splatter(cx, cy, n, R, col, rnd):
    out = ""
    for i in range(n):
        a = rnd.uniform(0, 6.28)
        d = rnd.uniform(R * 0.3, R)
        out += circle(cx + math.cos(a) * d, cy + math.sin(a) * d, rnd.uniform(2, 6), col, 0)
    return out


def compass(doc, P, rnd):
    out = circle(0, 0, 88, "#ffd24d", SW) + circle(0, 0, 70, "#fff6dc", SW)
    out += poly([(0, -65), (15, 0), (0, 65), (-15, 0)], "#e8343a", 4)
    out += poly([(0, 0), (15, 0), (0, 65), (-15, 0)], "#2f7de1", 0) + circle(0, 0, 8, INK, 0)
    return out


def spoon(doc, P, rnd):
    out = path("M-15,95 C-20,40 -10,0 -20,-20 C-30,-60 -20,-95 10,-95 C40,-95 45,-55 20,-20 C10,0 25,40 15,95 Z", "#d0d6de", SW)
    out += path("M5,-90 C-15,-70 -10,-40 0,-25", "none", 4)
    return out


def button_m(doc, P, rnd):
    out = circle(0, 0, 85, "#ffd24d", SW) + circle(0, 0, 65, "none", 4)
    for (x, y) in [(-20, -20), (20, -20), (-20, 20), (20, 20)]:
        out += circle(x, y, 10, "#c98a0c", 4)
    return out


def slipper(doc, P, rnd):
    out = path("M-95,40 C-95,0 -60,-10 -20,-15 L60,-25 C95,-25 100,40 70,55 L-80,60 C-95,60 -95,50 -95,40 Z", "#ff9ac8", SW)
    out += path("M-30,-15 C-20,-50 40,-60 60,-25", "#ffd1e6", SW)
    out += circle(10, -40, 14, "#ffffff", 3)
    return out


def chalk(doc, P, rnd):
    out = circle(0, 10, 85, "none", 8, 'stroke-dasharray="20 12" opacity="0.9"').replace('stroke="%s"' % INK, 'stroke="#ffffff"')
    out += g_(rect(-15, -60, 30, 120, "#ffffff", SW, 8), 40, -30, 1, 35)
    for i in range(6):
        a = math.radians(i * 60)
        out += poly(star_pts(math.cos(a) * 85, 10 + math.sin(a) * 85, 10, 4, 4), "#ffffff", 0)
    return out


def wax_seal(doc, P, rnd):
    out = poly(burst_pts(0, 0, 85, 70, 14, rnd), "#c8102e", SW)
    out += circle(0, 0, 50, "#a4161a", 4)
    out += poly(star_pts(0, 0, 30, 12), "#e8343a", 3)
    return out


def card_m(doc, P, rnd):
    out = rect(-60, -85, 120, 170, "#fff6dc", SW, 10)
    out += rect(-45, -70, 90, 60, P["m"], 4, 4)
    for i in range(4):
        out += line(-40, 10 + i * 18, 40, 10 + i * 18, "#8a6a3a", 4)
    return out


def jar(doc, P, rnd):
    out = rect(-60, -40, 120, 130, "#ffcf33", SW, 30)
    out += rect(-70, -65, 140, 30, "#8a5a2b", SW, 6)
    out += path("M-60,0 C-30,20 -10,-10 20,10 C40,25 55,10 60,0", "none", 4)
    out += hl_ellipse(-30, 30, 9, 30, 0)
    return out


def thimble(doc, P, rnd):
    out = path("M-55,80 L-45,-50 C-40,-90 40,-90 45,-50 L55,80 Z", "#b0b8c4", SW)
    for y in range(-50, 70, 22):
        for x in range(-40, 50, 20):
            out += circle(x, y, 4, "#7a8290", 0)
    out += rect(-62, 70, 124, 20, "#9aa2ae", SW, 6)
    out += path("M-20,-95 C-10,-110 10,-110 20,-95", "#7bd64a", 3)
    return out


def pouch(doc, P, rnd):
    out = path("M-70,90 C-95,40 -70,-20 -30,-35 L30,-35 C70,-20 95,40 70,90 Z", P["m"], SW)
    out += path("M-30,-35 C-45,-60 -20,-75 0,-60 C20,-75 45,-60 30,-35", P["l"], SW)
    out += line(-35, -35, 35, -35, INK, 6)
    out += sparkle(0, 25, 18, "#ffe14d")
    return out


def pebble(doc, P, rnd):
    out = path("M-80,30 C-90,-30 -30,-70 20,-65 C80,-60 95,0 75,40 C55,80 -60,85 -80,30 Z", P["m"], SW)
    out += path("M-30,-20 C-10,-30 20,-30 30,-10", "none", 4)
    out += hl_ellipse(-35, -25, 12, 20, 40)
    return out


def bookend(doc, P, rnd):
    out = rect(-80, 40, 160, 50, "#8a8f99", SW, 6)
    out += path("M-60,40 C-70,-30 -40,-80 0,-85 C40,-80 70,-30 60,40 Z", "#9aa2ae", SW)
    out += circle(-20, -30, 10, "#ffe14d", 3) + circle(20, -30, 10, "#ffe14d", 3)
    out += path("M-25,5 L-12,-5 L0,5 L12,-5 L25,5", "none", 4)
    out += poly([(-60, -40), (-95, -70), (-55, -60)], "#9aa2ae", SW) + poly([(60, -40), (95, -70), (55, -60)], "#9aa2ae", SW)
    return out


def belt(doc, P, rnd):
    out = rect(-95, -10, 190, 36, "#8a5a2b", SW, 6)
    for (x, c) in [(-55, "#e8343a"), (0, "#4fa8ff"), (55, "#3fbf5f")]:
        out += g_(bottle(doc, P, rnd, c), x, -25, 0.38)
    out += rect(-15, -12, 30, 40, "#ffd24d", SW, 4)
    return out


def glass_shard(doc, P, rnd):
    out = ""
    cols = ["#e8343a", "#2f7de1", "#ffcf33", "#3fbf5f"]
    pts = [[(-80, -60), (0, -90), (-10, 0)], [(0, -90), (80, -40), (-10, 0)], [(-80, -60), (-10, 0), (-60, 80)], [(80, -40), (-10, 0), (40, 90)]]
    for i, p in enumerate(pts):
        out += poly(p, cols[i], SW, 'opacity="0.95"')
    return out


def owl(doc, P, rnd):
    out = ellipse(0, 15, 70, 80, "#b08850", SW)
    out += circle(-28, -10, 26, "#ffffff", SW) + circle(28, -10, 26, "#ffffff", SW)
    out += circle(-28, -10, 11, INK, 0) + circle(28, -10, 11, INK, 0)
    out += poly([(-8, 10), (8, 10), (0, 28)], "#ffb21f", 3)
    out += poly([(-60, -50), (-40, -90), (-25, -55)], "#b08850", SW) + poly([(60, -50), (40, -90), (25, -55)], "#b08850", SW)
    return out


def gear_owl(doc, P, rnd):
    out = poly(burst_pts(0, 0, 100, 82, 12, rnd), "#c98a0c", SW)
    out += g_(owl(doc, P, rnd), 0, 0, 0.75)
    return out


def prism(doc, P, rnd):
    out = poly([(0, -90), (85, 70), (-85, 70)], "#e8f6ff", SW, 'opacity="0.95"')
    for i, c in enumerate(["#e8343a", "#ffcf33", "#3fbf5f", "#2f7de1"]):
        out += line(20, 0, 100, -40 + i * 18, c, 8)
    out += line(-100, 20, -20, 0, "#ffffff", 8)
    return out


def telescope(doc, P, rnd):
    out = g_(rect(-90, -22, 180, 44, P["m"], SW, 8) + rect(40, -28, 50, 56, P["d"], SW, 6), 0, -10, 1, -30)
    out += line(-10, 20, -50, 95, INK, 8) + line(-10, 20, 30, 95, INK, 8)
    out += sparkle(70, -80, 14, "#ffe14d")
    return out


def spiral(doc, P, rnd):
    pts = []
    for i in range(90):
        a = i * 0.25
        r = 4 + i * 1.0
        pts.append("%.1f,%.1f" % (math.cos(a) * r, math.sin(a) * r))
    d = "M" + " L".join(pts)
    out = '<path d="%s" fill="none" stroke="%s" stroke-width="16" stroke-linecap="round"/>' % (d, INK)
    out += '<path d="%s" fill="none" stroke="#8fd3ff" stroke-width="8" stroke-linecap="round"/>' % d
    return out


def sword(doc, P, rnd):
    out = poly([(-8, -100), (8, -100), (12, 40), (-12, 40)], "#d0d6de", SW)
    out += rect(-45, 40, 90, 16, "#ffd24d", SW, 6) + rect(-9, 56, 18, 40, "#8a5a2b", SW, 4)
    out += line(0, -90, 0, 35, "#ffffff", 3)
    return out


def paw(doc, P, rnd):
    out = ellipse(0, 30, 50, 42, P["m"], SW)
    for (x, y) in [(-55, -25), (-20, -55), (20, -55), (55, -25)]:
        out += ellipse(x, y, 18, 24, P["m"], SW)
    return out


def chain_book(doc, P, rnd):
    out = book(doc, {"m": "#5a1020", "d": "#3a0a14"}, rnd)
    for i in range(7):
        out += ellipse(-90 + i * 30, 0 + (i % 2) * 3, 16, 10, "none", 7) + ellipse(-90 + i * 30, 0 + (i % 2) * 3, 16, 10, "none", 3, 'stroke="#b0b8c4"').replace('stroke="%s" ' % INK, "", 1)
    out += circle(0, 0, 18, "#ff2a2a", 4, 'opacity="0.9"')
    return out


def letter(doc, P, rnd):
    out = rect(-85, -55, 170, 110, "#fff6dc", SW, 6)
    out += path("M-85,-55 L0,15 L85,-55", "none", SW)
    out += circle(0, 15, 16, "#c8102e", 4)
    return out


def tooth(doc, P, rnd):
    out = ""
    for s in (-1, 1):
        out += path("M%d,-80 C%d,-20 %d,40 %d,95 C%d,40 %d,-20 %d,-80 Z" % (s * 70, s * 60, s * 40, s * 20, s * 15, s * 25, s * 15), "#ffffff", SW)
    out += circle(15, 95, 6, "#7bd64a", 0) + circle(-22, 70, 4, "#7bd64a", 0)
    return out


def drop(doc, P, rnd, col="#1a7a3c"):
    shape = lambda f, sw: path("M0,-90 C30,-40 70,0 65,40 C60,80 30,95 0,95 C-30,95 -60,80 -65,40 C-70,0 -30,-40 0,-90 Z", f, sw)
    return cel(doc, shape, {"m": col, "d": shade_(col)}, -10, 20, hl_ellipse(-25, 20, 10, 22, 20))


def cloud(doc, P, rnd, col="#e0d0ff"):
    out = ""
    for (x, y, r) in [(-50, 20, 45), (0, -10, 55), (50, 20, 45), (0, 35, 50)]:
        out += circle(x, y, r, col, SW)
    for (x, y, r) in [(-50, 20, 40), (0, -10, 50), (50, 20, 40), (0, 35, 45)]:
        out += circle(x, y, r, col, 0)
    return out


def dust_bunny(doc, P, rnd):
    out = poly(burst_pts(0, 10, 85, 65, 20, rnd), "#9a9a9a", SW)
    out += circle(-25, 0, 14, "#ffffff", 3) + circle(25, 0, 14, "#ffffff", 3)
    out += circle(-22, 3, 6, INK, 0) + circle(28, 3, 6, INK, 0)
    return out


def sprout(doc, P, rnd):
    out = rect(-50, 30, 100, 65, "#c96a3a", SW, 10) + rect(-58, 20, 116, 22, "#d9824f", SW, 6)
    out += path("M0,20 C0,-20 5,-50 0,-70", "none", 6)
    out += g_(leaf(doc, P, rnd), -28, -40, 0.45, 180)
    out += g_(leaf(doc, P, rnd), 30, -60, 0.45, 0)
    return out


def tower(doc, P, rnd):
    return books(doc, P, rnd) + g_(scroll(doc, P, rnd), 20, -80, 0.5, 15)


def pillows(doc, P, rnd):
    out = ""
    cols = ["#ff9ac8", "#8fd3ff", "#ffe14d", "#b7f08a"]
    for i, (x, y) in enumerate([(-50, 50), (45, 50), (0, 0), (-35, -50), (40, -45)]):
        out += rect(x - 45, y - 25, 90, 50, cols[i % 4], SW, 22)
    return out


def fort_wall(doc, P, rnd):
    out = ""
    for row in range(4):
        for col in range(4):
            x = -95 + col * 48 + (24 if row % 2 else 0)
            out += rect(x, 40 - row * 32, 46, 30, "#9aa2ae" if (row + col) % 2 else "#b0b8c4", 4, 3)
    return out


def chick(doc, P, rnd):
    out = ellipse(0, 20, 70, 65, "#ffe14d", SW)
    out += circle(-25, 0, 9, INK, 0) + circle(25, 0, 9, INK, 0) + circle(-22, -3, 3, "#ffffff", 0)
    out += poly([(-10, 15), (10, 15), (0, 30)], "#ff8a1f", 3)
    out += path("M-70,20 C-95,0 -90,40 -65,45 Z", "#ffcf33", SW) + path("M70,20 C95,0 90,40 65,45 Z", "#ffcf33", SW)
    out += path("M-5,-45 C-15,-70 5,-70 0,-45 C10,-65 20,-55 5,-42", "#ffcf33", 3)
    return out


def fox(doc, P, rnd):
    out = path("M-70,-70 L-40,-20 L40,-20 L70,-70 L60,10 C40,60 -40,60 -60,10 Z", "#ff8a1f", SW)
    out += path("M-40,10 C-20,50 20,50 40,10 C20,20 -20,20 -40,10 Z", "#ffffff", 3)
    out += circle(-25, -5, 7, INK, 0) + circle(25, -5, 7, INK, 0) + ellipse(0, 30, 9, 6, INK, 0)
    out += path("M60,40 C110,30 110,-30 85,-50 C95,-10 80,20 55,25 Z", "#ffb21f", SW) + circle(92, -45, 10, "#ffe14d", 3)
    return out


def hedgehog(doc, P, rnd):
    out = poly(burst_pts(0, 10, 90, 60, 14, rnd), "#8a5a2b", SW)
    out += ellipse(45, 30, 45, 35, "#f2c49b", SW)
    out += circle(55, 20, 6, INK, 0) + circle(88, 35, 7, INK, 0)
    for (x, y, c) in [(-40, -40, "#ff7ab8"), (0, -60, "#ffe14d"), (-60, 10, "#8fd3ff")]:
        out += circle(x, y, 10, c, 3)
    return out


def sprite_m(doc, P, rnd):
    out = rect(-25, 10, 50, 70, "#fff1d6", SW, 16)
    out += path("M-85,20 C-85,-60 85,-60 85,20 C40,35 -40,35 -85,20 Z", "#7fe3ff", SW)
    out += circle(-12, 40, 6, INK, 0) + circle(12, 40, 6, INK, 0) + path("M-8,58 C-3,64 3,64 8,58", "none", 3)
    for (x, y) in [(-40, -10), (20, -25), (50, 5)]:
        out += circle(x, y, 8, "#ffffff", 0, 'opacity="0.9"')
    return out


def toad(doc, P, rnd):
    out = ellipse(0, 30, 90, 60, "#8a5ac8", SW)
    out += circle(-40, -25, 25, "#8a5ac8", SW) + circle(40, -25, 25, "#8a5ac8", SW)
    out += circle(-40, -25, 12, "#ffe14d", 3) + circle(40, -25, 12, "#ffe14d", 3) + rect(-44, -31, 8, 12, INK, 0) + rect(36, -31, 8, 12, INK, 0)
    out += path("M-50,40 C-20,60 20,60 50,40", "none", 5)
    out += g_(cloud(doc, P, rnd, "#efe6ff"), 70, -70, 0.35)
    return out


def cat(doc, P, rnd):
    out = path("M-70,-70 L-45,-25 L45,-25 L70,-70 L70,20 C60,70 -60,70 -70,20 Z", "#222233", SW)
    out += ellipse(-28, 0, 16, 12, "#d0d6de", 3) + ellipse(28, 0, 16, 12, "#d0d6de", 3)
    out += ellipse(-28, 0, 4, 10, INK, 0) + ellipse(28, 0, 4, 10, INK, 0)
    out += poly([(-6, 22), (6, 22), (0, 30)], "#ff9ac8", 0)
    for s in (-1, 1):
        out += line(s * 20, 32, s * 85, 22, "#d0d6de", 3) + line(s * 20, 38, s * 85, 44, "#d0d6de", 3)
    return out


def golem(doc, P, rnd):
    out = ""
    for (x, y, r, c) in [(0, 30, 55, "#9aa2ae"), (0, -45, 35, "#b0b8c4"), (-65, 20, 22, "#8a8f99"), (65, 20, 22, "#8a8f99")]:
        out += path("M%d,%d C%d,%d %d,%d %d,%d C%d,%d %d,%d %d,%d Z" % (x - r, y, x - r, y - r * 1.1, x + r, y - r * 1.1, x + r, y, x + r, y + r, x - r, y + r, x - r, y), c, SW)
    out += circle(-12, -48, 6, "#7fe3ff", 0) + circle(12, -48, 6, "#7fe3ff", 0)
    out += circle(30, 40, 6, "#3fbf5f", 0, 'opacity="0.8"')
    return out


def wisp(doc, P, rnd):
    out = path("M0,-80 C50,-80 70,-20 55,20 C40,60 20,70 0,95 C-5,70 -40,60 -55,20 C-70,-20 -50,-80 0,-80 Z", "#7fb9ff", SW)
    out += path("M-25,-5 C-18,-12 -10,-12 -5,-5", "none", 4) + path("M5,-5 C10,-12 18,-12 25,-5", "none", 4)
    out += ellipse(0, 20, 8, 5, INK, 0)
    out += sparkle(60, -60, 12) + sparkle(-60, -30, 9)
    return out


def dragon(doc, P, rnd):
    out = cup(doc, {"m": "#ffffff", "d": "#cfd8e6", "l": "#e8f0ff", "w": "#fff"}, rnd)
    out += path("M-40,-40 C-40,-90 40,-95 45,-45", "#3fbf5f", SW)
    out += circle(5, -70, 7, "#ffe14d", 3) + circle(6, -70, 3, INK, 0)
    out += poly([(30, -75), (55, -95), (45, -65)], "#3fbf5f", 3)
    out += g_(flame(doc, P, rnd), 75, -70, 0.25, 70)
    return out


def moth(doc, P, rnd):
    out = ""
    for s in (-1, 1):
        out += path("M0,0 C%d,-90 %d,-60 %d,-10 Z" % (s * 40, s * 110, s * 95), "#f5e6b8", SW)
        out += path("M0,5 C%d,40 %d,70 %d,40 Z" % (s * 30, s * 80, s * 75), "#e8d8a0", SW)
        out += circle(s * 60, -40, 12, "#ffcf33", 3)
    out += ellipse(0, 0, 12, 40, "#8a6a3a", SW)
    out += path("M-4,-38 C-15,-60 -25,-65 -30,-60 M4,-38 C15,-60 25,-65 30,-60", "none", 3)
    return out


def portrait_frame(doc, P, rnd):
    out = rect(-80, -95, 160, 190, "#c98a0c", SW, 8) + rect(-62, -77, 124, 154, P["m"], 4, 4)
    out += circle(0, -20, 30, "#f2c49b", 4) + path("M-45,60 C-40,10 40,10 45,60 Z", P["d"], 4)
    out += path("M-30,-35 C-20,-60 20,-60 30,-35 C20,-50 -20,-50 -30,-35 Z", "#ffffff", 3)
    return out


def door(doc, P, rnd):
    out = path("M-70,95 L-70,-40 C-70,-100 70,-100 70,-40 L70,95 Z", "#8a5a2b", SW)
    for x in (-35, 0, 35):
        out += line(x, -70, x, 90, "#5a3311", 4)
    out += g_(raven(doc, P, rnd), 0, -10, 0.35) + circle(45, 30, 8, "#ffd24d", 3)
    return out


def armor_helm(doc, P, rnd):
    out = path("M-60,90 L-65,-20 C-60,-90 60,-90 65,-20 L60,90 Z", "#b0b8c4", SW)
    out += rect(-50, -15, 100, 16, INK, 0, 4)
    out += line(0, -80, 0, 90, "#8a8f99", 4)
    out += path("M0,-80 C10,-110 40,-110 50,-95", "#e8343a", 6)
    return out


def staircase(doc, P, rnd):
    out = ""
    for i in range(6):
        out += rect(-90 + i * 28, 70 - i * 28, 60, 26, "#9a7a5a", SW, 3)
    out += path("M-80,-80 C-40,-100 0,-60 40,-90", "none", 5, 'stroke-dasharray="12 10"')
    return out


def statue(doc, P, rnd):
    out = rect(-70, 60, 140, 35, "#8a8f99", SW, 4)
    out += g_(griffin(doc, {"m": "#9aa2ae", "d": "#6a707a"}, rnd), 0, -15, 0.8)
    out += g_(feather(doc, {"m": "#ffd24d", "d": "#c98a0c"}, rnd), 80, -45, 0.3, 40)
    return out


def vault(doc, P, rnd):
    out = circle(0, 0, 92, "#6a707a", SW) + circle(0, 0, 70, "#8a8f99", SW)
    for i in range(8):
        a = math.radians(i * 45)
        out += line(math.cos(a) * 20, math.sin(a) * 20, math.cos(a) * 62, math.sin(a) * 62, "#ff2a2a", 6)
    out += circle(0, 0, 18, "#ff2a2a", 4)
    return out


def pudding(doc, P, rnd):
    out = path("M-85,70 C-90,-20 -60,-75 0,-75 C60,-75 90,-20 85,70 Z", "#b0602a", SW)
    out += path("M-75,-30 C-60,-75 60,-75 75,-30 C60,-10 40,-35 20,-15 C0,-35 -30,-5 -45,-25 C-60,-10 -70,-20 -75,-30 Z", "#fff1d6", SW)
    out += circle(0, -80, 14, "#e8343a", 4)
    out += circle(-30, 15, 14, "#ffffff", 3) + circle(30, 15, 14, "#ffffff", 3) + circle(-27, 18, 6, INK, 0) + circle(33, 18, 6, INK, 0)
    out += ellipse(80, 80, 0.1, 0.1, "none", 0)
    out += rect(-100, 70, 200, 16, "#ffffff", SW, 8)
    return out


def gadget(doc, P, rnd):
    out = ellipse(0, 20, 75, 50, "#b0b8c4", SW)
    out += circle(55, -15, 22, "#b0b8c4", SW) + circle(-30, -25, 18, "#b0b8c4", SW)
    out += poly(burst_pts(0, 20, 30, 22, 8, rnd), "#ffd24d", 4)
    out += path("M-75,30 C-100,30 -100,60 -80,70", "none", 5)
    return out


def magic_circle(doc, P, rnd):
    out = circle(0, 0, 92, "none", 6) + circle(0, 0, 92, "none", 3, 'stroke="%s"' % P["l"]).replace('stroke="%s" ' % INK, "", 1)
    out += circle(0, 0, 66, "none", 4)
    out += poly(star_pts(0, 0, 66, 26, 6), "none", 4)
    return out


MOTIFS = {k: v for k, v in globals().items() if callable(v) and not k.startswith("_") and k not in (
    "cel", "hl_ellipse", "shade_", "g_", "splatter", "circle", "ellipse", "line", "path", "poly", "rect", "sparkle",
    "star_pts", "burst_pts")}
