"""Split a 4x3 enemy sticker sheet (transparent PNG) into one WebP cut-out per enemy.

Usage:  python3 tools/art/split_enemy_sheet.py "<sheet.png>"
Needs:  pip install numpy pillow opencv-python-headless

Used for Khen's "Whimsical Monster Sticker Sheet" (8 Dec 2026): the 12 batch-2
normal enemies in reading order. Each creature is found as a blob of opaque
pixels, given to the grid cell its centre falls in, trimmed and written to
public/art/enemies/enemy_<id>.webp (the same place cutout_enemies.py writes).
"""
import os
import sys
import numpy as np, cv2
from PIL import Image
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'art', 'enemies')
im = np.array(Image.open(sys.argv[1]).convert('RGBA'))
H, W = im.shape[:2]
a = im[:, :, 3].copy()
a[a <= 10] = 0
im[:, :, 3] = a
ids = ['chili_imp','gingerbread_brawler','sticky_toffee_pudding','salt_and_pepper',
       'brass_bookend_hound','homesick_letter','detention_clock','chalk_and_duster',
       'briar_weasel','witchcap_toadstool','spiderling_brood','fox_and_crow']
m = (a > 0).astype(np.uint8)
m2 = cv2.dilate(m, np.ones((5, 5), np.uint8))
n, lab, stats, cent = cv2.connectedComponentsWithStats(m2, 8)
cells = {i: np.zeros((H, W), bool) for i in range(12)}
for k in range(1, n):
    if stats[k, cv2.CC_STAT_AREA] < 30: continue
    cx, cy = cent[k]
    col = min(3, int(cx // (W / 4))); row = min(2, int(cy // (H / 3)))
    cells[row * 4 + col] |= (lab == k)
for i, eid in enumerate(ids):
    mask = cells[i] & (a > 0)
    ys, xs = np.where(mask)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    out = im.copy(); out[~mask, 3] = 0
    crop = out[y0:y1, x0:x1]
    img = Image.fromarray(crop)
    img.save(os.path.join(OUT, f'enemy_{eid}.webp'), 'WEBP', quality=92, method=6, alpha_quality=90)
    print(eid, (x0, y0, x1, y1), img.size)
