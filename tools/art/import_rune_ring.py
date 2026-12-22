"""Cuts Khen's gold rune ring (near-black canvas) out as src/art/ui/rune_ring.webp, the border round a rune.

Usage: python3 tools/art/import_rune_ring.py <ring.jpg> [out.webp] [widen]
The canvas inside and outside the ring goes clear; the band between the gold
lines stays dark, so the ring reads on any card art. `widen` stretches the band
inward (1 = as painted): the ring is drawn as small as 24 px, where the painted
band would be under 2 px wide.
"""
import os
import sys

import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'ui', 'rune_ring.webp')
SIZE = 256
BIG = SIZE * 4


def main(path: str, out: str = OUT, widen: float = 1.6) -> None:
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    gold = a.max(2) > 90
    ys, xs = np.where(gold)
    cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
    r = np.hypot(xs - cx, ys - cy)
    r1, r0 = np.percentile(r, 99.9) + 2, np.percentile(r, 0.1) - 2
    # polar remap: output radius (0..1 of the ring) back to the painted band
    yy, xx = np.mgrid[0:BIG, 0:BIG].astype(np.float32) + 0.5 - BIG / 2
    d = np.hypot(xx, yy) / (BIG / 2 - 8)
    inner = 1 - (1 - r0 / r1) * widen
    src = r0 + (d - inner) / (1 - inner) * (r1 - r0)
    dn = np.maximum(np.hypot(xx, yy), 1e-3)
    sx = np.clip(cx + xx / dn * src, 0, a.shape[1] - 1).astype(int)
    sy = np.clip(cy + yy / dn * src, 0, a.shape[0] - 1).astype(int)
    rgb = a[sy, sx]
    # a little brighter: thin gold lines go dull once shrunk
    lum = np.clip((rgb.max(2) - 60) / 60, 0, 1)[..., None]
    rgb = np.clip(rgb * (1 + 0.35 * lum), 0, 255) * lum + np.array([20, 13, 8]) * (1 - lum)
    alpha = ((d >= inner) & (d <= 1)) * 255
    im = Image.fromarray(np.dstack([rgb, alpha]).astype(np.uint8), 'RGBA').resize((SIZE, SIZE), Image.LANCZOS)
    im.save(out, quality=92, method=6)
    print('rune_ring', im.size, f'hole {inner:.3f} of the radius')


if __name__ == '__main__':
    main(sys.argv[1], *sys.argv[2:3], *map(float, sys.argv[3:4]))
