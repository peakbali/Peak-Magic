"""Cut Khen's card frames (project folder "card design new/") into game textures.

Usage:  python3 tools/art/import_card_frames.py "<card design new folder>" [out_dir]
Then:   python3 tools/art/make_art_thumbs.py

26 frames painted on flat hot pink, with a hot pink art window: Spell, Ward and
Growth at levels 1 to 4, the same again for Grand Spells, the basic card and Jinx.

Every frame comes out with the SAME layout, so src/ui/CardView.ts needs only one
set of positions (LAYOUT and SLOTS there). The card's body (its rails, without
ribbon ends, vines or the bottom point) is fitted to 440 x 632 card units, and
the rows in between are shifted a little so the title banner and the type plate
share the same centre lines on all of them. What sticks out of the body is kept
in a margin around it.
"""
import os
import sys

import cv2
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'frames')

# card units; keep in step with FRAME_PAD, LAYOUT.titleY and LAYOUT.plate.y in CardView.ts
CARD_W, CARD_H = 440, 632
PAD_X, PAD_TOP, PAD_BOTTOM = 18, 22, 20
BANNER_Y, PLATE_Y = 343, 593
SCALE = 2  # texture pixels per card unit

# Measured on the paintings, in source pixels: body left, right, top, bottom,
# then the centre rows of the title banner and the type plate.
SPELL = (80, 1583, 80, 2397, 1372, 2244)
WARD_LOW = (86, 1580, 90, 2400, 1327, 2240)
GROWTH = (78, 1597, 84, 2410, 1343, 2255)
WARD_HIGH = (78, 1597, 72, 2410, 1343, 2256)
GRAND = (102, 1561, 110, 2372, 1318, 2263)
GRAND_GROWTH = (102, 1561, 110, 2388, 1325, 2278)
JINX = (55, 1612, 51, 2398, 1325, 2261)

SOURCES = {
    'basic card': ('basic', SPELL),
    'jinx': ('jinx', JINX),
    'spell lv 1': ('spell_1', SPELL),
    'spell lv 2': ('spell_2', SPELL),
    'spell lv 3': ('spell_3', SPELL),
    'spell lv 4': ('spell_4', SPELL),
    'ward lv 1': ('ward_1', WARD_LOW),
    'ward lv 2': ('ward_2', WARD_LOW),
    'ward 3': ('ward_3', WARD_HIGH),
    'WARD 4': ('ward_4', WARD_HIGH),
    'growth lv 1': ('growth_1', GROWTH),
    'growth lv 2': ('growth_2', GROWTH),
    'growth lv 3': ('growth_3', GROWTH),
    'growth lv 4': ('growth_4', GROWTH),
    'grand spell lv 1': ('grand_spell_1', GRAND),
    'grand spell lv 2': ('grand_spell_2', GRAND),
    'grand spell 3': ('grand_spell_3', GRAND),
    'grand spell 4': ('grand_spell_4', GRAND),
    'grand ward lv 1': ('grand_ward_1', GRAND),
    'grand ward 2': ('grand_ward_2', GRAND),
    'grand ward 3': ('grand_ward_3', GRAND),
    'grand ward 4': ('grand_ward_4', GRAND),
    'grand growth 1': ('grand_growth_1', GRAND_GROWTH),
    'grand growth 2': ('grand_growth_2', GRAND_GROWTH),
    'grand growth 3': ('grand_growth_3', GRAND_GROWTH),
    'grand growth lv 4': ('grand_growth_4', GRAND_GROWTH),
}


def key_pink(path: str) -> np.ndarray:
    """The painting as premultiplied RGBA floats (0-1), hot pink made clear."""
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32) / 255
    # how pink a pixel is: 1 for the flat background, near 0 for painted colours
    pink = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]
    # only the background and its soft edge: purple paint elsewhere stays solid
    near = cv2.dilate((pink > 0.7).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    alpha = np.where(near, 1 - np.clip((pink - 0.06) / 0.86, 0, 1), 1)
    alpha[alpha < 0.03] = 0
    # take the pink's share out of the edge pixels
    rgb = np.clip(a - (1 - alpha[..., None]) * np.array([1, 0, 1], np.float32), 0, alpha[..., None])
    # and any pink cast left on them
    edge = near & (alpha > 0)
    cap = rgb[..., 1] + 0.08 * alpha
    for ch in (0, 2):
        cast = edge & (np.minimum(rgb[..., 0], rgb[..., 2]) > cap)
        rgb[..., ch] = np.where(cast, np.minimum(rgb[..., ch], cap), rgb[..., ch])
    return np.dstack([rgb, alpha]).astype(np.float32)


def fit(rgba: np.ndarray, body) -> Image.Image:
    left, right, top, bottom, banner, plate = body
    k = SCALE * 2  # drawn at twice the size, then halved, for clean edges
    w, h = (CARD_W + PAD_X * 2) * k, (CARD_H + PAD_TOP + PAD_BOTTOM) * k
    ux = (np.arange(w) + 0.5) / k - PAD_X
    uy = (np.arange(h) + 0.5) / k - PAD_TOP
    sy = (bottom - top) / CARD_H
    units = [-PAD_TOP, 0, BANNER_Y, PLATE_Y, CARD_H, CARD_H + PAD_BOTTOM]
    rows = [top - PAD_TOP * sy, top, banner, plate, bottom, bottom + PAD_BOTTOM * sy]
    mx = (left + ux * (right - left) / CARD_W).astype(np.float32)
    my = np.interp(uy, units, rows).astype(np.float32)
    big = cv2.remap(rgba, np.tile(mx, (h, 1)), np.tile(my[:, None], (1, w)), cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
    out = cv2.resize(big, (w // 2, h // 2), interpolation=cv2.INTER_AREA)
    alpha = out[..., 3:]
    rgb = np.where(alpha > 0, out[..., :3] / np.maximum(alpha, 1e-3), 0)
    return Image.fromarray((np.clip(np.dstack([rgb, alpha]), 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')


def main() -> None:
    src = sys.argv[1]
    out_dir = sys.argv[2] if len(sys.argv) > 2 else OUT
    os.makedirs(out_dir, exist_ok=True)
    for f, (name, body) in SOURCES.items():
        im = fit(key_pink(os.path.join(src, f'{f}.jpeg')), body)
        dst = os.path.join(out_dir, f'frame_{name}.webp')
        im.save(dst, 'WEBP', quality=88, method=6, alpha_quality=90)
        print(f'frame_{name} {im.width}x{im.height} {os.path.getsize(dst) // 1024} KB')


if __name__ == '__main__':
    main()
