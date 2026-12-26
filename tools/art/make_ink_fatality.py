#!/usr/bin/env python3
"""Black and white brush-ink art for the enemy fatality (src/ui/fatality.ts).

  python3 tools/art/make_ink_fatality.py            # brush stroke, splatters, paper
  python3 tools/art/make_ink_fatality.py <painting>... # enemies redrawn in ink

A painting is a file of public/art/enemies without enemy_ and .webp: an elite or
boss id, a storyline's version (bobby_star) or an angry face (bobby_star_angry).

Everything goes to public/art/ink/. An enemy's ink picture is made from its own
painting (public/art/enemies); a hand-painted one can replace the file, as long
as it is a cut-out with a see-through background.
Needs pillow, numpy and scipy.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parents[2] / 'public' / 'art'
OUT = ROOT / 'ink'


def noise(rng, shape, scale, aspect=(1, 1)):
    """Smooth noise, about -1..1."""
    n = nd.gaussian_filter(rng.standard_normal(shape), (scale * aspect[0], scale * aspect[1]), mode='wrap')
    return n / (np.abs(n).max() + 1e-9)


def step(x, lo, hi):
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def save(name, ink, alpha, quality=88):
    """ink: 0 black .. 1 white."""
    v = (np.clip(ink, 0, 1) * 255).astype(np.uint8)
    a = (np.clip(alpha, 0, 1) * 255).astype(np.uint8)
    Image.fromarray(np.dstack([v, v, v, a]), 'RGBA').save(OUT / f'{name}.webp', quality=quality, method=6)
    print(name, v.shape[::-1], (OUT / f'{name}.webp').stat().st_size // 1024, 'KB')


def enemy(eid):
    rng = np.random.default_rng(7)
    im = Image.open(ROOT / 'enemies' / f'enemy_{eid}.webp').convert('RGBA')
    pad = 40
    big = Image.new('RGBA', (im.width + pad * 2, im.height + pad * 2))
    big.paste(im, (pad, pad))
    px = np.asarray(big).astype(np.float32) / 255
    a = px[..., 3]
    lum = px[..., :3] @ np.array([0.3, 0.59, 0.11], np.float32)
    h, w = a.shape

    # a hand-held brush wobbles: push every pixel about a little
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    dy, dx = noise(rng, (h, w), 9) * 3.2, noise(rng, (h, w), 9) * 3.2
    warp = lambda c: nd.map_coordinates(c, [yy + dy, xx + dx], order=1)
    a, lum = warp(a), warp(lum)

    # wisps of smoke or glow are too thin to be inked as a body
    body = step(a, 0.86, 0.95)
    # drop what is left of them: small pieces that are not joined to the body
    lab, n = nd.label(nd.binary_opening(body > 0.5, iterations=5))
    if n > 1:
        size = nd.sum(np.ones_like(lab), lab, range(1, n + 1))
        keep = np.isin(lab, 1 + np.flatnonzero(size > size.max() * 0.2))
        body = body * nd.binary_dilation(keep, iterations=7)
    inside = body > 0.5
    lo, hi = np.percentile(lum[inside], [3, 97])
    lum = np.clip((lum - lo) / (hi - lo), 0, 1)
    lum = np.where(inside, lum, 1)

    # brush lines: where the painting is darker than its surroundings
    fine = nd.gaussian_filter(lum, 1.2)
    line = step(nd.gaussian_filter(lum, 7) - fine, 0.05, 0.15)

    # two washes of thinned ink and solid black, with ragged, streaky borders
    streak = noise(rng, (h, w), 2.2, (0.7, 7)) * 0.10 + noise(rng, (h, w), 16) * 0.10
    form = nd.gaussian_filter(lum, 3.5)
    # darker towards the feet, so the figure has weight
    tone = form + streak - 0.16 * (yy / h - 0.35)
    ink = np.ones((h, w))
    ink = np.minimum(ink, 1 - 0.20 * step(-tone, -0.66, -0.60))
    ink = np.minimum(ink, 1 - 0.52 * step(-tone, -0.47, -0.42))
    ink = np.minimum(ink, 1 - 1.00 * step(-tone, -0.31, -0.27))
    ink = np.minimum(ink, 1 - line)

    # the outline: one thick-and-thin stroke around the body
    dist = nd.distance_transform_edt(~inside)
    width = 5 + noise(rng, (h, w), 26) * 5
    rim = 1 - step(dist, width, width + 2)
    # a sliver of bare paper around it, so dark bodies stand clear of the black brush sweep
    bare = 1 - step(dist, width + 7, width + 9)
    alpha = np.maximum(body, bare)
    ink = np.where(inside, ink * body, 1 - rim)

    # ink flicked off the brush around it
    for _ in range(46):
        ang, d = rng.uniform(0, 2 * np.pi), rng.uniform(0.75, 1.1)
        cx, cy = w / 2 + np.cos(ang) * w * 0.48 * d, h / 2 + np.sin(ang) * h * 0.48 * d
        r = rng.uniform(1.2, 6)
        dot = 1 - step(np.hypot(xx - cx, yy - cy), r, r + 1.5)
        ink = np.where(dot > alpha, 0, ink)
        alpha = np.maximum(alpha, dot)
    save(f'ink_{eid}', ink, alpha)


def stroke(name, w, h, seed, dry):
    """One sweep of a wide brush, wet on the left, running dry to the right."""
    rng = np.random.default_rng(seed)
    x = np.linspace(0, 1, w)[None, :]
    y = np.linspace(-1, 1, h)[:, None]
    bend = 0.12 * np.sin(x * np.pi * 0.9) + 0.05 * noise(rng, (1, w), 60)
    # a round, wet start, then a slow taper
    prof = 0.80 * np.sqrt(np.clip(1 - (1 - np.clip(x / 0.10, 0, 1)) ** 2, 0, 1)) * (1 - 0.35 * step(x, 0.55, 1))
    d = np.abs(y - bend + 0.06) / (prof + noise(rng, (h, w), 4, (1, 7)) * 0.10 + 1e-3)
    body = (1 - step(d, 0.93, 0.97)) * (prof > 0.12)
    # each bristle is a long thin line that gives out at its own point
    bristle = noise(rng, (h, 1), 1.1) * 0.55 + noise(rng, (h, 1), 5) * 0.45
    grain = noise(rng, (h, w), 1.0, (1, 46)) * 0.55
    ends = x + bristle * 0.75 + grain * 0.6 + np.clip(d, 0, 1) ** 3 * 0.25
    body = body * (1 - step(ends, dry, dry + 0.10))
    # dry streaks where the paper shows through, all along the stroke
    gap = noise(rng, (h, w), 1.0, (1, 60)) + noise(rng, (h, 1), 1.2) * 0.35 + x * 0.35
    body = body * (1 - step(gap, 0.62, 0.72))
    body = body * (1 - step(x + bristle * 0.1, 0.88, 0.97))
    save(name, np.zeros_like(body), body, 80)


def splat(name, s, seed, spread):
    """Thrown ink. Drops pull into each other where they touch, like wet ink does.
    spread: how wide the throw fans out (radians); pi is all around."""
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:s, 0:s].astype(np.float32) / s
    ox = 0.5 if spread > 2 else 0.2
    xx, yy = xx - ox, yy - 0.5
    f = np.zeros((s, s), np.float32)
    for _ in range(9):  # the blot
        cx, cy = rng.normal(0, 0.045, 2)
        f += rng.uniform(0.02, 0.055) ** 2 / ((xx - cx) ** 2 + (yy - cy) ** 2 + 1e-6)
    for _ in range(120):  # the throw: many small drops, few big ones, stretched along their path
        t = rng.uniform(-spread, spread) if spread > 2 else rng.normal(0, spread)
        far = min(0.46 if spread > 2 else 0.74, 0.07 + rng.exponential(0.14 if spread > 2 else 0.24))
        u, v = xx * np.cos(t) + yy * np.sin(t) - far, -xx * np.sin(t) + yy * np.cos(t)
        size = 0.0035 + 0.017 * rng.random() ** 4
        f += size ** 2 / ((u / rng.uniform(1, 4.5)) ** 2 + v ** 2 + 1e-7) * (np.hypot(u, v) < size * 9)
    # one crisp pixel of edge, however slowly the ink thins out there
    gy, gx = np.gradient(f)
    edge = (f - 1) / (np.hypot(gx, gy) * 1.4 + 1e-6) + 0.5
    save(name, np.zeros((s, s)), np.where(f > 1.5, 1, edge), 80)


def paper():
    rng = np.random.default_rng(3)
    h, w = 1024, 640
    v = 0.945 + noise(rng, (h, w), 90) * 0.02 + noise(rng, (h, w), 0.8) * 0.02
    v += noise(rng, (h, w), 1.0, (0.7, 14)) * 0.018 + noise(rng, (h, w), 1.0, (14, 0.7)) * 0.012
    y, x = np.mgrid[-1:1:h * 1j, -1:1:w * 1j]
    v -= 0.13 * step(np.hypot(x * 0.8, y * 0.85), 0.55, 1.35)
    save('ink_paper', v, np.ones((h, w)), 80)


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    if len(sys.argv) > 1:
        for e in sys.argv[1:]:
            enemy(e)
    else:
        stroke('ink_stroke', 1024, 384, 11, 0.62)
        stroke('ink_cut', 1024, 96, 5, 0.80)
        splat('ink_splat_1', 768, 21, np.pi)
        splat('ink_splat_2', 768, 22, np.pi)
        splat('ink_spray', 512, 23, 0.33)
        paper()
