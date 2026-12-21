"""Keys Khen's round wand-skill frame (hot pink canvas) into src/art/ui/wand_skill_frame.webp.

Usage: python3 tools/art/import_wand_frame.py <frame.jpg>
Loose sparks and wisps outside the frame are dropped (only the piece joined to the
centre is kept), then it is trimmed and centred in a 256 px square.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, os.path.dirname(__file__))
from import_menu_frame import key_pink  # noqa: E402
from import_ui_art import trim  # noqa: E402

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'ui', 'wand_skill_frame.webp')
SIZE = 256
PAD = 2


def main_piece(alpha: np.ndarray) -> np.ndarray:
    """Mask of the opaque region joined to the image centre (flood fill at 1/4 size)."""
    small = np.asarray(Image.fromarray(alpha).resize((alpha.shape[1] // 4, alpha.shape[0] // 4), Image.BILINEAR)) > 128
    seen = np.zeros_like(small)
    seen[small.shape[0] // 2, small.shape[1] // 2] = True
    while True:
        grow = seen.copy()
        grow[1:] |= seen[:-1]
        grow[:-1] |= seen[1:]
        grow[:, 1:] |= seen[:, :-1]
        grow[:, :-1] |= seen[:, 1:]
        grow &= small
        if (grow == seen).all():
            break
        seen = grow
    m = Image.fromarray((seen * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))
    return np.asarray(m.resize((alpha.shape[1], alpha.shape[0]), Image.BILINEAR)) / 255


def main(path: str) -> None:
    rgba = key_pink(np.asarray(Image.open(path).convert('RGB'))).copy()
    rgba[..., 3] = (rgba[..., 3] * main_piece(rgba[..., 3])).astype(np.uint8)
    rgba = trim(rgba, 128)
    im = Image.fromarray(rgba)
    k = (SIZE - PAD * 2) / max(im.width, im.height)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    out = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    out.paste(im, ((SIZE - im.width) // 2, (SIZE - im.height) // 2), im)
    out.save(OUT, quality=90, method=6)
    print('wand_skill_frame', im.size)


if __name__ == '__main__':
    main(sys.argv[1])
