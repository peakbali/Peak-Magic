"""Cut the painted header icon sheet into the top-bar icons.

Usage:  python3 tools/art/import_header_icons.py "<UI ART/Gemini_Generated_Image_xo38kexo38kexo38.jpg>" [out_dir]

The sheet is 8 icons in a 4 x 2 grid on a plain white background (prompt order:
heart, mana crystal, gold coin, deck, map scroll, spellbook, pause, gear). Each
grid cell is cut on its own: the white around the icon is flooded from the cell
border, the edge is softened by how far each pixel is from white (and the white
taken back out of its colour, so no pale fringe shows on the dark bar), then the
icon is trimmed, centred on a square and saved as src/art/ui/hud_<name>.webp.
The gear's centre hole is white too and is cleared the same way.
"""
import os
import sys

import cv2
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'ui')
SIZE = 192
NAMES = [['hud_heart', 'hud_mana', 'hud_coin', 'hud_deck'], ['hud_map', 'hud_book', 'hud_pause', 'hud_gear']]
HOLES = {'hud_gear'}  # icons whose enclosed white is see-through


def cut(cell: np.ndarray, holes: bool) -> Image.Image:
    g = cell.astype(np.float32)
    d = 255 - g.min(2)  # distance from white
    white = (d < 26).astype(np.uint8)
    n, lab = cv2.connectedComponents(white, connectivity=4)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(edge))
    if holes:
        _, lab2, st, _ = cv2.connectedComponentsWithStats(white, connectivity=4)
        for k in range(1, lab2.max() + 1):
            if st[k, cv2.CC_STAT_AREA] > 1500:
                bg |= lab2 == k
    keep = ~bg
    # keep the biggest piece (drops stray specks of glow)
    _, lab3, st3, _ = cv2.connectedComponentsWithStats(keep.astype(np.uint8), connectivity=8)
    k = 1 + int(np.argmax(st3[1:, cv2.CC_STAT_AREA]))
    keep = lab3 == k
    if holes:
        keep &= ~bg
    else:
        inv = (~keep).astype(np.uint8)
        _, lab4 = cv2.connectedComponents(inv, connectivity=4)
        outer = set(np.unique(np.concatenate([lab4[0], lab4[-1], lab4[:, 0], lab4[:, -1]]))) - {0}
        keep |= (inv == 1) & ~np.isin(lab4, list(outer))
    # soft edge: inside a thin band at the boundary, alpha follows the distance from white
    band = cv2.dilate(keep.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    inner = cv2.erode(keep.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    a = np.where(inner, 1.0, np.where(band, np.clip((d - 10) / 70, 0, 1), 0.0)).astype(np.float32)
    a = np.maximum(a, keep.astype(np.float32) * np.clip((d - 10) / 70, 0, 1))
    a = cv2.GaussianBlur(a, (3, 3), 0)
    # un-mix the white from semi-transparent edge pixels
    safe = np.maximum(a, 1e-3)[..., None]
    rgb = np.clip((g - 255 * (1 - a[..., None])) / safe, 0, 255)
    rgb = np.where(a[..., None] > 0.98, g, rgb)
    ys, xs = np.where(a > 0.04)
    pad = 4
    y0, y1, x0, x1 = max(0, ys.min() - pad), ys.max() + pad + 1, max(0, xs.min() - pad), xs.max() + pad + 1
    rgba = np.dstack([rgb, a * 255])[y0:y1, x0:x1].astype(np.uint8)
    im = Image.fromarray(rgba, 'RGBA')
    side = max(im.size)
    sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    sq.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
    return sq.resize((SIZE, SIZE), Image.LANCZOS)


def main() -> None:
    src = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else OUT
    os.makedirs(out, exist_ok=True)
    a = np.asarray(Image.open(src).convert('RGB'))
    h, w = a.shape[:2]
    for r, row in enumerate(NAMES):
        for c, name in enumerate(row):
            cell = a[r * h // 2:(r + 1) * h // 2, c * w // 4:(c + 1) * w // 4]
            im = cut(cell, name in HOLES)
            p = os.path.join(out, f'{name}.webp')
            im.save(p, 'WEBP', quality=92)
            print(p)


if __name__ == '__main__':
    main()
