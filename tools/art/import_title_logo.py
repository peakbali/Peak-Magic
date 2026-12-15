"""Keys Khen's gold PEAK MAGIC logo (flat magenta background) into src/art/ui/title_logo.webp.

Usage: python3 tools/art/import_title_logo.py "<UI ART>/title-logo.jpeg"
The magenta (also inside the letter holes) is keyed and un-mixed so edges keep the dark
outline with no pink fringe; the result is trimmed to the visible letters and saved 1200 px wide.
"""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from import_ui_art import key_magenta, trim  # noqa: E402

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'ui', 'title_logo.webp')
WIDTH = 1200
PAD = 4


def main(path: str) -> None:
    rgb = np.asarray(Image.open(path).convert('RGB'))
    rgba = trim(key_magenta(rgb), 40)
    im = Image.fromarray(rgba)
    k = (WIDTH - PAD * 2) / im.width
    im = im.resize((WIDTH - PAD * 2, round(im.height * k)), Image.LANCZOS)
    out = Image.new('RGBA', (WIDTH, im.height + PAD * 2), (0, 0, 0, 0))
    out.paste(im, (PAD, PAD), im)
    out.save(OUT, quality=90, method=6)
    print('title_logo', out.size, os.path.getsize(OUT))


if __name__ == '__main__':
    main(sys.argv[1])
