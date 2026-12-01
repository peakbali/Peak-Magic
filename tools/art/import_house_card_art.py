"""Cuts the 20 Store house card paintings out of the two sheets in "STARTER CARD ART/".

Usage: python3 tools/art/import_house_card_art.py "<STARTER CARD ART folder>" [out_dir]

Each sheet is 5 x 2 arched panels on a grey background, labelled card_<id>.png
underneath (ids 151-155 and 251-255 on one, 351-355 and 451-455 on the other).
Panels are found by scanning for the non-grey columns and rows, then trimmed
to their painted window and laid into the card art window the same way as the
starter cards (see import_starter_art.build). Output: src/art/cards/card_<id>.webp
"""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from import_starter_art import OUT, build  # noqa: E402

SHEETS = {
    'Gemini_Generated_Image_jphyn8jphyn8jphy.jpg': [['151', '152', '153', '154', '155'], ['251', '252', '253', '254', '255']],
    'Gemini_Generated_Image_3bz5tm3bz5tm3bz5.jpg': [['351', '352', '353', '354', '355'], ['451', '452', '453', '454', '455']],
}


def runs(v: np.ndarray, th: float, min_len: int = 100) -> list[tuple[int, int]]:
    out, s = [], None
    for i, x in enumerate(list(v) + [0]):
        if x > th and s is None:
            s = i
        elif x <= th and s is not None:
            if i - s > min_len:
                out.append((s, i))
            s = None
    return out


def window(panel: Image.Image) -> Image.Image:
    """Trims a panel to its painted window: drops the dark frame and any black below the arch."""
    a = np.asarray(panel.convert('L')).astype(int)
    lit = a > 45
    ys = np.where(lit.mean(1) > 0.25)[0]
    xs = np.where(lit.mean(0) > 0.25)[0]
    if len(ys) < 50 or len(xs) < 50:
        return panel
    x0, x1, y0, y1 = xs[0], xs[-1], ys[0], ys[-1]
    inset = 10
    return panel.crop((x0 + inset, y0 + inset, x1 - inset, y1 - inset))


def main() -> None:
    src = sys.argv[1]
    out_dir = sys.argv[2] if len(sys.argv) > 2 else OUT
    os.makedirs(out_dir, exist_ok=True)
    for name, grid in SHEETS.items():
        sheet = Image.open(os.path.join(src, name)).convert('RGB')
        a = np.asarray(sheet).astype(int)
        diff = np.abs(a - a[5, 5]).sum(2) > 60
        cols = runs(diff.mean(0), 0.3)
        rows = runs(diff.mean(1), 0.3)
        assert len(cols) == 5 and len(rows) == 2, (name, cols, rows)
        for r, ids in enumerate(grid):
            for c, cid in enumerate(ids):
                panel = sheet.crop((cols[c][0], rows[r][0], cols[c][1], rows[r][1]))
                im = build(window(panel))
                dst = os.path.join(out_dir, f'card_{cid}.webp')
                im.save(dst, 'WEBP', quality=86, method=6)
                print(f'card_{cid} {im.width}x{im.height} {os.path.getsize(dst) // 1024} KB')


if __name__ == '__main__':
    main()
