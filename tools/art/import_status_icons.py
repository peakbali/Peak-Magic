"""Cut the painted status and intent icon sheet into game icons.

Usage:  python3 tools/art/import_status_icons.py "<STATUS & INTENT ART.jpg>" [out_dir]

The sheet is a grid of square-ish painted tiles on a grey checkerboard, each with
a (sometimes wrong) file name printed under it. Tiles were matched by eye against
design/art-prompts-remaining.md section 2. Each tile is cut out (the checkerboard
around its rounded frame flood-filled to transparent), trimmed, padded to a
square and saved as src/art/ui/<name>.webp at SIZE pixels.
"""
import os
import sys

import cv2
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'ui')
SIZE = 128

# Tile boxes on a 1000 x 1000 preview of the 2048 sheet: (x0, x1) per column, (y0, y1) per row.
SQ = [(25, 120), (155, 250), (292, 387), (452, 547), (613, 708), (750, 845), (878, 973)]
ROW3 = [(30, 120), (153, 243), (277, 367), (395, 485), (513, 603), (632, 723), (750, 840), (878, 968)]
ROW4 = [(33, 118), (153, 238), (275, 360), (395, 480), (513, 598), (633, 718), (752, 837), (872, 960)]
ROW5 = [(30, 118), (153, 238), (277, 362), (395, 480), (513, 598), (633, 718), (752, 838)]
ROW6 = [(28, 120), (150, 240), (272, 360), (393, 480), (512, 600), (632, 720), (755, 840), (878, 965)]
ROWS = [
    ((12, 113), SQ, ['icon_block', 'icon_armor', 'icon_burn', 'icon_poison', 'icon_bleed', 'icon_weak', 'icon_exposed']),
    ((150, 250), SQ, [None, 'icon_frail', 'icon_power', 'icon_fury', 'icon_mend', 'icon_thorns', 'icon_focus']),
    ((293, 393), SQ, ['icon_stun', 'icon_paralyze', 'icon_cursed', None, 'icon_web', 'icon_phoenix', None]),
    ((438, 592), ROW3, ['icon_next_attack', 'icon_next_turn_attack', 'icon_double_damage', 'icon_spirit_burn',
                        'icon_spirit_mend', 'icon_retain', 'icon_barricade', None]),
    ((630, 718), ROW4, [None, 'icon_draw_next', 'icon_discount', 'icon_evade', 'icon_battle_plan', 'icon_mana_next',
                        'icon_buff', 'icon_debuff']),
    ((757, 845), ROW5, [None, 'icon_ember_clock', None, None, None, None, None]),
    ((868, 958), ROW6, ['intent_attack', 'intent_attack_multi', 'intent_block', 'intent_armor', 'intent_buff',
                        'intent_debuff', 'intent_heal', 'intent_unknown']),
]


def cut(a: np.ndarray, box: tuple[int, int, int, int]) -> Image.Image:
    x0, y0, x1, y1 = box
    m = 14  # margin, sheet pixels
    crop = a[max(0, y0 - m):y1 + m, max(0, x0 - m):x1 + m].copy()
    g = crop.astype(int)
    grey = (g.max(2) - g.min(2) < 14) & (g.mean(2) > 36) & (g.mean(2) < 100)
    # flood the checkerboard from the crop border
    bg = np.zeros(grey.shape, np.uint8)
    seed = grey.astype(np.uint8)
    n, lab = cv2.connectedComponents(seed, connectivity=4)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    for k in edge:
        bg[lab == k] = 1
    fg = (bg == 0).astype(np.uint8)
    # keep the biggest solid piece (drops label letters peeking into the margin)
    n, lab, st, _ = cv2.connectedComponentsWithStats(fg, connectivity=4)
    k = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
    keep = lab == k
    # fill holes inside the tile
    inv = (~keep).astype(np.uint8)
    n, lab2 = cv2.connectedComponents(inv, connectivity=4)
    outer = set(np.unique(np.concatenate([lab2[0], lab2[-1], lab2[:, 0], lab2[:, -1]]))) - {0}
    hole = (inv == 1) & ~np.isin(lab2, list(outer))
    keep |= hole
    alpha = cv2.GaussianBlur(keep.astype(np.float32), (3, 3), 0)
    ys, xs = np.where(keep)
    crop = crop[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    alpha = alpha[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    h, w = alpha.shape
    if h > w * 1.15:
        # the tall card-shaped tiles (row 4): keep the middle square, give it a fresh rounded frame
        t = (h - w) // 2
        crop = crop[t:t + w]
        r = max(4, w // 9)
        mask = np.zeros((w, w), np.uint8)
        cv2.rectangle(mask, (r, 0), (w - 1 - r, w - 1), 255, -1)
        cv2.rectangle(mask, (0, r), (w - 1, w - 1 - r), 255, -1)
        for cx, cy in ((r, r), (w - 1 - r, r), (r, w - 1 - r), (w - 1 - r, w - 1 - r)):
            cv2.circle(mask, (cx, cy), r, 255, -1)
        bw = max(3, w // 40)
        inner = cv2.erode(mask, np.ones((bw * 2 + 1, bw * 2 + 1), np.uint8))
        crop[(mask > 0) & (inner == 0)] = (18, 12, 10)
        alpha = cv2.GaussianBlur(mask.astype(np.float32) / 255, (3, 3), 0)
    rgba = np.dstack([crop, (alpha * 255).astype(np.uint8)])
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
    f = a.shape[1] / 1000
    for (y0, y1), cols, names in ROWS:
        for (x0, x1), name in zip(cols, names):
            if not name:
                continue
            im = cut(a, (int(x0 * f), int(y0 * f), int(x1 * f), int(y1 * f)))
            p = os.path.join(out, f'{name}.webp')
            im.save(p, 'WEBP', quality=90)
            print(p)


if __name__ == '__main__':
    main()
