"""Re-cuts the four enemies whose soft glow left white patches (2026-12-23).

Usage:  python3 tools/art/recut_glowing_enemies.py "<ENEMIES ART folder>" [enemy_id ...]
Needs:  pip install numpy pillow opencv-python-headless

cutout_enemies.py takes the pale glow on the grey canvas for paint. Here everything outside
the ink line that is not darker than the canvas is background, and only the colour of the
glow is kept, as a see-through tint. Writes public/art/enemies/enemy_<id>.webp.
"""

import os
import sys

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from cutout_enemies import MAX_SIDE, OUT, fit_background  # noqa: E402

LUMA = np.array([0.299, 0.587, 0.114], np.float32)
# file; tint: how coloured a pale pixel may be and still be glow; gaps: boxes (x0, y0, x1, y1 px)
# in which enclosed canvas is cut out; flat: how close to the canvas colour those gaps are;
# paint: polygons that are never background (hourglass, small flames);
# glow_rgb: one colour for the whole glow
ENEMIES = {
    'cake_of_many_tiers': dict(file='q9zb0gq9zb0gq9zb.jpg', tint=38, flat=40, gaps=[(540, 1090, 645, 1210)], glow_rgb=(255, 190, 110),
                               paint=[[(953, 245), (967, 265), (973, 280), (970, 297), (955, 301), (943, 292), (943, 277), (952, 262)],
                                      [(1066, 243), (1072, 258), (1082, 270), (1079, 290), (1064, 292), (1056, 283), (1061, 265)]]),
    'cleverdore': dict(file='qri4dgqri4dgqri4(7).jpg', tint=38, flat=14, gaps=[(560, 1150, 860, 1900)],
                       paint=[[(410, 410), (442, 657), (593, 647), (567, 388)]]),
    'rick': dict(file='qri4dgqri4dgqri4.jpg', tint=26, flat=80, gaps=[(200, 750, 720, 1130), (1130, 640, 1330, 860), (1440, 840, 1620, 980), (480, 1150, 1500, 1640), (300, 1000, 640, 1500)]),
    'acro': dict(file='qri4dgqri4dgqri4(6).jpg', tint=24, flat=22, gaps=[(480, 1180, 760, 1400), (800, 1160, 1800, 1700), (1560, 1000, 1800, 1700)]),
}


def cutout(path: str, tint: float, flat: float, gaps: list[tuple[int, int, int, int]], paint: list[list[tuple[int, int]]] | None = None,
           glow_rgb: tuple[int, int, int] | None = None) -> Image.Image:
    img = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    h, w, _ = img.shape
    bg = fit_background(img)
    d = cv2.GaussianBlur(img, (0, 0), 1) - bg
    lum = d @ LUMA
    pale = ((lum > -10) & (np.abs(d - d.mean(-1, keepdims=True)).max(-1) < tint)).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(pale, connectivity=4)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    out = np.isin(lab, edge[edge != 0])
    dist = np.linalg.norm(d, axis=2)
    for x0, y0, x1, y1 in gaps:
        for i in np.unique(lab[y0:y1, x0:x1]):
            x, y, bw, bh, area = st[i]
            if i == 0 or area < 60 or x < x0 or y < y0 or x + bw > x1 or y + bh > y1:
                continue
            if np.median(dist[y:y + bh, x:x + bw][lab[y:y + bh, x:x + bw] == i]) < flat:
                out |= lab == i
    if paint:
        keep_in = np.zeros((h, w), np.uint8)
        cv2.fillPoly(keep_in, [np.array(q, np.int32) for q in paint], 1)
        out &= keep_in == 0

    # the figure: what is left, without specks
    fg = (~out).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
    for i in range(1, n):
        x, y, bw, bh, area = st[i]
        if area < 500 or x == 0 or y == 0 or x + bw == w or y + bh == h:
            fg[lab == i] = 0
    cross = cv2.getStructuringElement(cv2.MORPH_CROSS, (3, 3))
    core = cv2.erode(fg, cross)
    solid = np.clip(cv2.GaussianBlur(core.astype(np.float32), (0, 0), 1.1) * 1.6 - 0.3, 0, 1)
    # rim pixels take the ink just inside them, so none of the canvas grey stays
    ink = cv2.erode(core, cross)
    f = ink.astype(np.float32)
    inside = cv2.GaussianBlur(img * f[..., None], (0, 0), 1.6) / np.maximum(cv2.GaussianBlur(f, (0, 0), 1.6), 1e-3)[..., None]
    rgb = np.where((ink == 0)[..., None], np.minimum(img, np.where(inside > 0, inside, img)), img)

    # the glow: only its colour, never its white
    c = cv2.GaussianBlur(img, (0, 0), 1.2) - bg
    c = np.maximum(c - c.min(-1, keepdims=True) - 7, 0)
    top = c.max(-1)
    glow = np.clip(top / 90, 0, 0.7)
    n, lab, st, _ = cv2.connectedComponentsWithStats((glow > 0.02).astype(np.uint8), connectivity=8)
    near = cv2.dilate(fg, np.ones((3, 3), np.uint8)) > 0
    keep = np.unique(lab[near])
    glow *= np.isin(lab, keep[keep != 0])
    hue = 255 * (0.45 + 0.55 * c / np.maximum(top, 1)[..., None])

    if glow_rgb:
        hue[:] = glow_rgb

    a = solid + glow * (1 - solid)
    rgb = (rgb * solid[..., None] + hue * (glow * (1 - solid))[..., None]) / np.maximum(a, 1e-3)[..., None]
    ys, xs = np.where(a > 0.12)
    pad = round(0.012 * w)
    box = np.s_[max(0, ys.min() - pad):ys.max() + pad, max(0, xs.min() - pad):xs.max() + pad]
    im = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), a * 255]).astype(np.uint8)[box])
    s = MAX_SIDE / max(im.size)
    return im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS) if s < 1 else im


def main() -> None:
    src, only = sys.argv[1], set(sys.argv[2:])
    for eid, e in ENEMIES.items():
        if only and eid not in only:
            continue
        args = {k: v for k, v in e.items() if k != 'file'}
        im = cutout(os.path.join(src, 'Gemini_Generated_Image_' + e['file']), **args)
        dst = os.path.join(OUT, f'enemy_{eid}.webp')
        im.save(dst, 'WEBP', quality=92, method=6, alpha_quality=90)
        print(f'{eid:26s} {im.width}x{im.height} {os.path.getsize(dst) // 1024:4d} KB')


if __name__ == '__main__':
    main()
