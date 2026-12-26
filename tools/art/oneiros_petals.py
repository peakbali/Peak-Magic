"""Lifts the painted poppy petals off the two Oneiroi paintings (Khen 2026-12-26).

The story draws its own drifting petals over them (src/ui/petals.ts), so the
painted ones are found by colour, painted over from their surroundings, and a
few of the biggest become the moving sprites. Used by import_portal_art.py;
needs opencv (pip install opencv-python-headless).
"""
import cv2
import numpy as np
from PIL import Image

CELL = 72
CELLS = 8

# original pixels: where floating petals are, small areas low over the field
# (only strong red there), and the glowing hand, which stays as painted
AREAS = {
    'oneiros': {
        'air': [[(1190, 150), (2688, 60), (2688, 940), (1190, 940)]],
        'low': [[(1400, 940), (1480, 940), (1480, 1000), (1400, 1000)], [(1640, 960), (1700, 960), (1700, 1020), (1640, 1020)]],
        'keep': [[(1100, 560), (1230, 560), (1320, 690), (1320, 800), (1100, 800)]],
    },
    'oneiros_tall': {
        'air': [[(985, 300), (1360, 300), (1360, 900), (1240, 920), (1130, 920), (1010, 800)]],
        'low': [],
        'keep': [[(900, 900), (1060, 860), (1160, 930), (1160, 1100), (900, 1100)]],
    },
}


def _area(shape, polys) -> np.ndarray:
    m = np.zeros(shape, np.uint8)
    for p in polys:
        cv2.fillPoly(m, [np.array(p)], 1)
    return m > 0


def _disc(d: int) -> np.ndarray:
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (d, d))


def lift(im: Image.Image, what: str) -> tuple[Image.Image, list[np.ndarray]]:
    """The painting without its floating petals, and the biggest petals cut out (RGBA)."""
    rgb = np.asarray(im)
    hue, sat, val = (c.astype(int) for c in cv2.split(cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)))
    red = (hue < 8) | (hue > 168)
    a = AREAS[what]
    keep = _area(hue.shape, a['keep'])
    soft = red & (sat > 125) & (val > 105) & _area(hue.shape, a['air'])
    hard = red & (sat > 150) & (val > 140) & _area(hue.shape, a['low'])
    found = ((soft | hard) & ~keep).astype(np.uint8)
    found = cv2.morphologyEx(found, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    n, labels, stats, _ = cv2.connectedComponentsWithStats(found, connectivity=8)
    light = cv2.medianBlur(val.astype(np.uint8), 61) > 105
    hole = np.zeros(found.shape, np.uint8)
    petals = []
    for i in range(1, n):
        x, y, w, h, size = stats[i]
        if size < 12 or size > 2500:
            continue
        pad = 16
        box = np.s_[max(0, y - pad):y + h + pad, max(0, x - pad):x + w + pad]
        one = (labels[box] == i).astype(np.uint8)
        # against open sky the ink outline shows too, so take more (not beside the wing: its ink would smear)
        sky = light[box].all()
        hole[box] |= cv2.dilate(one, _disc(25 if sky else 15))
        hull = cv2.contourArea(cv2.convexHull(cv2.findNonZero(one)))
        # single petals only, not clumps
        if 280 < size < 1100 and max(w, h) < CELL - 12 and size > 0.74 * hull:
            petals.append((size, x, y, w, h, one, box))
    clean = cv2.inpaint(rgb[:, :, ::-1].copy(), hole * 255, 7, cv2.INPAINT_TELEA)[:, :, ::-1]
    petals.sort(key=lambda p: -p[0])
    cuts = []
    for _, x, y, w, h, one, box in petals:
        alpha = cv2.GaussianBlur(cv2.dilate(one, _disc(7)) * 255, (0, 0), 1)
        cut = np.dstack([rgb[box], alpha])
        ys, xs = np.nonzero(alpha > 4)
        cuts.append(cut[ys.min():ys.max() + 1, xs.min():xs.max() + 1])
    return Image.fromarray(clean.copy()), cuts


def strip(cuts: list[np.ndarray]) -> Image.Image:
    """The first CELLS petals side by side, one per CELL-wide square."""
    out = Image.new('RGBA', (CELL * CELLS, CELL))
    for i, c in enumerate(cuts[:CELLS]):
        p = Image.fromarray(c)
        out.paste(p, (i * CELL + (CELL - p.width) // 2, (CELL - p.height) // 2))
    return out
