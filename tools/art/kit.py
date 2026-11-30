"""Comic-book SVG drawing kit: bold ink outlines, cel shading, halftone dots,
sunbursts and speed lines. Used by gen_art.py. Pure Python, no deps.

Godot imports SVG with ThorVG, so only basic SVG is used: path, circle,
ellipse, rect, polygon, line, linear/radial gradients, clipPath, transforms.
No <text>, no filters, no patterns.
"""
import math
import random

INK = "#111111"
SW = 5  # base ink stroke width


class Doc:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.defs = []
        self.body = []
        self._id = 0

    def uid(self, p="g"):
        self._id += 1
        return "%s%d" % (p, self._id)

    def add(self, s):
        self.body.append(s)

    def lin(self, c1, c2, x1=0, y1=0, x2=0, y2=1):
        i = self.uid("lg")
        self.defs.append('<linearGradient id="%s" x1="%s" y1="%s" x2="%s" y2="%s"><stop offset="0" stop-color="%s"/><stop offset="1" stop-color="%s"/></linearGradient>' % (i, x1, y1, x2, y2, c1, c2))
        return "url(#%s)" % i

    def rad(self, c1, c2, cx=0.5, cy=0.5, r=0.6):
        i = self.uid("rg")
        self.defs.append('<radialGradient id="%s" cx="%s" cy="%s" r="%s"><stop offset="0" stop-color="%s"/><stop offset="1" stop-color="%s"/></radialGradient>' % (i, cx, cy, r, c1, c2))
        return "url(#%s)" % i

    def clip(self, shape):
        i = self.uid("cp")
        self.defs.append('<clipPath id="%s">%s</clipPath>' % (i, shape))
        return "url(#%s)" % i

    def svg(self):
        return ('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">'
                '<defs>%s</defs>%s</svg>\n' % (self.w, self.h, self.w, self.h, "".join(self.defs), "".join(self.body)))


# ---------------------------------------------------------------- colour helpers
def hex2rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def rgb2hex(r, g, b):
    return "#%02x%02x%02x" % (max(0, min(255, int(r))), max(0, min(255, int(g))), max(0, min(255, int(b))))


def shade(h, k):
    """k<0 darker, k>0 lighter"""
    r, g, b = hex2rgb(h)
    if k < 0:
        return rgb2hex(r * (1 + k), g * (1 + k), b * (1 + k))
    return rgb2hex(r + (255 - r) * k, g + (255 - g) * k, b + (255 - b) * k)


def pal(main):
    return {"m": main, "d": shade(main, -0.38), "l": shade(main, 0.45), "w": shade(main, 0.8)}


# ---------------------------------------------------------------- primitives
def ink(sw=SW):
    return 'stroke="%s" stroke-width="%s" stroke-linejoin="round" stroke-linecap="round"' % (INK, sw)


def path(d, fill, sw=SW, extra=""):
    return '<path d="%s" fill="%s" %s %s/>' % (d, fill, ink(sw) if sw else 'stroke="none"', extra)


def circle(cx, cy, r, fill, sw=SW, extra=""):
    return '<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" %s %s/>' % (cx, cy, r, fill, ink(sw) if sw else 'stroke="none"', extra)


def ellipse(cx, cy, rx, ry, fill, sw=SW, extra=""):
    return '<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" fill="%s" %s %s/>' % (cx, cy, rx, ry, fill, ink(sw) if sw else 'stroke="none"', extra)


def rect(x, y, w, h, fill, sw=SW, rx=0, extra=""):
    return '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="%.1f" fill="%s" %s %s/>' % (x, y, w, h, rx, fill, ink(sw) if sw else 'stroke="none"', extra)


def poly(pts, fill, sw=SW, extra=""):
    return '<polygon points="%s" fill="%s" %s %s/>' % (" ".join("%.1f,%.1f" % p for p in pts), fill, ink(sw) if sw else 'stroke="none"', extra)


def line(x1, y1, x2, y2, col=INK, sw=SW, extra=""):
    return '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%s" stroke-linecap="round" %s/>' % (x1, y1, x2, y2, col, sw, extra)


def g(content, tx=0, ty=0, rot=0, sc=1, extra=""):
    return '<g transform="translate(%.1f %.1f) rotate(%.1f) scale(%.3f)" %s>%s</g>' % (tx, ty, rot, sc, extra, content)


def star_pts(cx, cy, r1, r2, n=5, rot=-90):
    pts = []
    for i in range(n * 2):
        a = math.radians(rot + i * 180 / n)
        r = r1 if i % 2 == 0 else r2
        pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    return pts


def burst_pts(cx, cy, r1, r2, n, rnd):
    pts = []
    for i in range(n * 2):
        a = 2 * math.pi * i / (n * 2)
        r = (r1 * rnd.uniform(0.85, 1.15)) if i % 2 == 0 else r2 * rnd.uniform(0.9, 1.1)
        pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    return pts


def shaded(doc, shape_svg_nostroke, fill_main, fill_dark, stroke_shape, angle=35, cx=0, cy=0, size=200):
    """Cel shading: draw shape, clip a dark half-plane across it, then ink outline."""
    cid = doc.clip(shape_svg_nostroke)
    a = math.radians(angle)
    # big dark polygon on one side of a line through (cx,cy)
    dx, dy = math.cos(a), math.sin(a)
    L = size * 3
    p1 = (cx - dy * L + dx * size * 0.15, cy + dx * L + dy * size * 0.15)
    p2 = (cx + dy * L + dx * size * 0.15, cy - dx * L + dy * size * 0.15)
    p3 = (p2[0] + dx * L, p2[1] + dy * L)
    p4 = (p1[0] + dx * L, p1[1] + dy * L)
    out = shape_svg_nostroke.replace('fill="X"', 'fill="%s"' % fill_main)
    out += '<g clip-path="%s">%s</g>' % (cid, poly([p1, p2, p3, p4], fill_dark, 0))
    out += stroke_shape
    return out


# ---------------------------------------------------------------- backgrounds
def sunburst(cx, cy, n, R, col, op, rot=0):
    out = []
    for i in range(n):
        a1 = math.radians(rot + i * 360 / n)
        a2 = math.radians(rot + (i + 0.5) * 360 / n)
        out.append(poly([(cx, cy), (cx + math.cos(a1) * R, cy + math.sin(a1) * R), (cx + math.cos(a2) * R, cy + math.sin(a2) * R)], col, 0, 'opacity="%s"' % op))
    return "".join(out)


def halftone(x0, y0, w, h, step, maxr, col, op, fx, fy):
    """Dots that shrink with distance from focus (fx, fy)."""
    out = []
    dmax = math.hypot(w, h)
    y = y0
    row = 0
    while y < y0 + h + step:
        x = x0 + (step / 2 if row % 2 else 0)
        while x < x0 + w + step:
            d = math.hypot(x - fx, y - fy) / dmax
            r = maxr * max(0.0, 1.0 - d * 1.6)
            if r > 0.6:
                out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="%s"/>' % (x, y, r, col, op))
            x += step
        y += step * 0.866
        row += 1
    return "".join(out)


def speedlines(cx, cy, n, r1, r2, col, sw, rnd, op=0.8):
    out = []
    for i in range(n):
        a = rnd.uniform(0, 2 * math.pi)
        rr1 = r1 * rnd.uniform(0.9, 1.3)
        out.append(line(cx + math.cos(a) * rr1, cy + math.sin(a) * rr1, cx + math.cos(a) * r2, cy + math.sin(a) * r2, col, sw * rnd.uniform(0.5, 1.2), 'opacity="%s"' % op))
    return "".join(out)


def splatter(cx, cy, n, R, col, rnd, op=0.9):
    out = []
    for i in range(n):
        a = rnd.uniform(0, 2 * math.pi)
        d = rnd.uniform(R * 0.3, R)
        out.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="%s"/>' % (cx + math.cos(a) * d, cy + math.sin(a) * d, rnd.uniform(1.5, 6), col, op))
    return "".join(out)


def sparkle(cx, cy, r, col="#ffffff", sw=3):
    pts = star_pts(cx, cy, r, r * 0.28, 4, -90)
    return poly(pts, col, sw)


def panel_bg(doc, w, h, c1, c2, rnd, rays=True, dots=True):
    fill = doc.lin(c1, c2, 0, 0, 1, 1)
    out = rect(0, 0, w, h, fill, 0)
    cx, cy = w * rnd.uniform(0.35, 0.65), h * rnd.uniform(0.35, 0.6)
    if rays:
        out += sunburst(cx, cy, rnd.choice([14, 16, 18, 20]), max(w, h) * 1.2, "#ffffff", 0.13, rnd.uniform(0, 30))
    if dots:
        corner = rnd.choice([(0, 0), (w, 0), (0, h), (w, h)])
        out += halftone(0, 0, w, h, 11, 4.2, "#000000", 0.28, corner[0], corner[1])
    return out, cx, cy
