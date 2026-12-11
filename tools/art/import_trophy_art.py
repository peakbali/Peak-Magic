"""Cut Khen's watercolour trophy into the House Cup trophies (gold, silver, bronze).

Usage:  python3 tools/art/import_trophy_art.py <trophy.jpg> [out_dir]

The painting is one gold cup on a wooden plinth, on plain white with gold
splatter and a grey wash under it. The white is flooded from the border (and
from the two big gaps inside the handles), only the cup itself is kept (the
splatter and the wash are dropped), the edge is softened by its distance from
white and un-mixed from it, then the cut-out is trimmed and saved as
src/art/ui/trophy_gold.webp. Silver and bronze are the same painting with the
metal (everything above the plinth, plus the plaque) recoloured; the wooden
plinth keeps its colour.
"""
import os
import sys

import cv2
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'ui')
HEIGHT = 320  # px tall; drawn at most ~80 units, so ~4 px per unit
# where the wooden plinth and its brass plaque sit in the painting (fractions of width / height)
PLINTH = (0.362, 0.680, 0.632, 0.904)
PLAQUE = (0.414, 0.728, 0.584, 0.812)


def cutout(g: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    d = 255 - g.min(2)  # distance from white
    sat = g.max(2) - g.min(2)
    # the grey wash under the plinth: pale and colourless
    wash = (d < 90) & (sat < 28)
    white = ((d < 30) | wash).astype(np.uint8)
    _, lab, st, _ = cv2.connectedComponentsWithStats(white, connectivity=4)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(edge))
    w = g.shape[1]
    for k in range(1, lab.max() + 1):  # gaps inside the handles (the bowl's own white shine stays)
        cx = st[k, cv2.CC_STAT_LEFT] + st[k, cv2.CC_STAT_WIDTH] / 2
        if st[k, cv2.CC_STAT_AREA] > 1500 and abs(cx / w - 0.5) > 0.12:
            bg |= lab == k
    # below the cup's foot only the plinth is kept: no wash or splatter beside or under it
    h = g.shape[0]
    x0, y0, x1, y1 = PLINTH
    side = np.zeros((h, w), bool)
    side[int(y0 * h):] = True
    side[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)] = False
    bg |= side
    keep = ~bg
    keep = cv2.morphologyEx(keep.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) > 0
    _, lab3, st3, _ = cv2.connectedComponentsWithStats(keep.astype(np.uint8), connectivity=8)
    k = 1 + int(np.argmax(st3[1:, cv2.CC_STAT_AREA]))
    keep = lab3 == k
    inv = (~keep).astype(np.uint8)
    _, lab4, st4, _ = cv2.connectedComponentsWithStats(inv, connectivity=4)
    outer = set(np.unique(np.concatenate([lab4[0], lab4[-1], lab4[:, 0], lab4[:, -1]]))) - {0}
    for k in range(1, lab4.max() + 1):  # fill small specks of white inside the cup (highlights)
        if k not in outer and st4[k, cv2.CC_STAT_AREA] <= 1500:
            keep |= lab4 == k
    band = cv2.dilate(keep.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    inner = cv2.erode(keep.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    soft = np.clip((d - 10) / 70, 0, 1)
    a = np.where(inner, 1.0, np.where(band & keep, soft, 0.0)).astype(np.float32)
    a = cv2.GaussianBlur(a, (3, 3), 0)
    safe = np.maximum(a, 1e-3)[..., None]
    rgb = np.clip((g - 255 * (1 - a[..., None])) / safe, 0, 255)
    rgb = np.where(a[..., None] > 0.98, g, rgb)
    return rgb, a


def metal_mask(a: np.ndarray) -> np.ndarray:
    """1 on the metal (everything but the wooden plinth), soft-edged."""
    h, w = a.shape
    m = np.ones_like(a)
    x0, y0, x1, y1 = PLINTH
    m[int(y0 * h) + 6:, :] = 0
    x0, y0, x1, y1 = PLAQUE
    m[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)] = 1
    return cv2.GaussianBlur(m, (9, 9), 0)


def recolour(rgb: np.ndarray, m: np.ndarray, kind: str) -> np.ndarray:
    lum = (rgb @ np.array([0.3, 0.55, 0.15]))[..., None] / 255
    if kind == 'silver':
        # cool grey with a lift, keeping the painted light and dark
        lum = np.clip(lum * 1.12 + 0.04, 0, 1)
        tint = np.array([0.93, 0.97, 1.04])
        out = np.clip(lum * 255 * tint, 0, 255)
    else:  # bronze: a deeper, redder copper
        hsv = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
        hsv[..., 0] = np.clip(hsv[..., 0] - 7, 0, 179)
        hsv[..., 1] = np.clip(hsv[..., 1] * 0.92, 0, 255)
        hsv[..., 2] = hsv[..., 2] * 0.86
        out = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2RGB).astype(np.float32)
    return rgb * (1 - m[..., None]) + out * m[..., None]


def save(rgb: np.ndarray, a: np.ndarray, box, path: str) -> None:
    y0, y1, x0, x1 = box
    im = Image.fromarray(np.dstack([rgb, a * 255])[y0:y1, x0:x1].astype(np.uint8), 'RGBA')
    im = im.resize((round(im.width * HEIGHT / im.height), HEIGHT), Image.LANCZOS)
    im.save(path, 'WEBP', quality=86, method=6)
    print(path, im.size, os.path.getsize(path), 'bytes')


def main() -> None:
    src = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else OUT
    os.makedirs(out, exist_ok=True)
    g = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
    rgb, a = cutout(g)
    ys, xs = np.where(a > 0.04)
    pad = 4
    box = (max(0, ys.min() - pad), ys.max() + pad + 1, max(0, xs.min() - pad), xs.max() + pad + 1)
    save(rgb, a, box, os.path.join(out, 'trophy_gold.webp'))
    m = metal_mask(a)
    for kind in ('silver', 'bronze'):
        save(recolour(rgb, m, kind), a, box, os.path.join(out, f'trophy_{kind}.webp'))


if __name__ == '__main__':
    main()
