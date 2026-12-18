"""Keys Khen's Daily Challenge calendar icon (hot pink canvas) into src/art/ui/side_daily.webp.

Usage: python3 tools/art/import_daily_icon.py <calendar.jpg>
Trimmed and centred in a 256 px square, like the other side_* title icons.
"""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from import_menu_frame import key_pink  # noqa: E402
from import_ui_art import trim  # noqa: E402

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'ui', 'side_daily.webp')
SIZE = 256
PAD = 6


def main(path: str) -> None:
    rgba = trim(key_pink(np.asarray(Image.open(path).convert('RGB'))), 40)
    im = Image.fromarray(rgba)
    k = (SIZE - PAD * 2) / max(im.width, im.height)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    out = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    out.paste(im, ((SIZE - im.width) // 2, (SIZE - im.height) // 2), im)
    out.save(OUT, quality=90, method=6)
    print('side_daily', im.size)


if __name__ == '__main__':
    main(sys.argv[1])
