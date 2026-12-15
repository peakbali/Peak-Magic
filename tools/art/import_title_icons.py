"""Cuts Khen's 3x3 title-menu icon sheet (magenta background) into src/art/ui/nav_*.webp and side_*.webp.

Usage: python3 tools/art/import_title_icons.py "<UI ART>/title-menu-icons-sheet.jpg"
Reading order of the sheet: nav_store, nav_library, nav_home / nav_bestiary, nav_history, side_help /
side_install, side_apk, side_cup. Each icon is keyed, trimmed and centred in a 256 px square.
"""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from import_ui_art import key_magenta, trim  # noqa: E402

NAMES = ['nav_store', 'nav_library', 'nav_home', 'nav_bestiary', 'nav_history', 'side_help', 'side_install', 'side_apk', 'side_cup']
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'ui')
SIZE = 256
PAD = 6


def main(path: str) -> None:
    rgb = np.asarray(Image.open(path).convert('RGB'))
    h, w = rgb.shape[:2]
    for i, name in enumerate(NAMES):
        r, c = divmod(i, 3)
        cell = rgb[r * h // 3:(r + 1) * h // 3, c * w // 3:(c + 1) * w // 3]
        rgba = trim(key_magenta(cell), 40)
        im = Image.fromarray(rgba)
        k = (SIZE - PAD * 2) / max(im.width, im.height)
        im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
        out = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
        out.paste(im, ((SIZE - im.width) // 2, (SIZE - im.height) // 2), im)
        out.save(os.path.join(OUT, f'{name}.webp'), quality=90, method=6)
        print(name, im.size)


if __name__ == '__main__':
    main(sys.argv[1])
