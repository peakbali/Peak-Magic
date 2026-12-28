"""Cuts Khen's leaderboard logo (trophy on a podium, dark teal backdrop) out for the title's top bar,
and makes the 512 px picture Play Console wants for the leaderboard (backdrop kept).

Usage: python3 tools/art/import_leaderboard_icon.py <logo.jpg> [play_console_icon.png]
Writes src/art/ui/side_leaderboard.webp, 256 px square like the other side_* title icons.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'ui', 'side_leaderboard.webp')
SIZE = 256
PAD = 6
WORK = 1024


def reach(open_: np.ndarray, start: tuple[int, int]) -> np.ndarray:
    """The part of `open_` connected to `start`."""
    im = Image.fromarray(np.where(open_, 255, 0).astype(np.uint8)).copy()  # writable
    ImageDraw.floodfill(im, start, 128)
    return np.asarray(im) == 128


def cut(im: Image.Image) -> Image.Image:
    im = im.convert('RGB').resize((WORK, WORK), Image.LANCZOS)
    r, g, b = (np.asarray(im).astype(int)[..., i] for i in range(3))
    # the backdrop is bluish; the frame, leaves and ribbon are gold with a brown edge.
    # The sparkles' soft light over the backdrop is dull, so it goes too.
    solid = (r - b > 22) & (r > 48)
    # close hairline gaps so the backdrop can't leak into the medallion
    solid_im = Image.fromarray(np.where(solid, 255, 0).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
    outside = reach(np.asarray(solid_im) < 128, (0, 0))
    # only the medallion itself: loose sparkles around it are specks at 40 px
    shape = Image.fromarray(np.where(outside, 0, 255).astype(np.uint8)).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.MaxFilter(9))
    body = reach(np.asarray(shape) > 128, (WORK // 2, WORK // 2))
    alpha = Image.fromarray(np.where(body, 255, 0).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1))
    out = im.convert('RGBA')
    out.putalpha(alpha)
    return out.crop(alpha.getbbox())


def main(path: str, console: str | None) -> None:
    src = Image.open(path)
    im = cut(src)
    k = (SIZE - PAD * 2) / max(im.size)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    out = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    out.paste(im, ((SIZE - im.width) // 2, (SIZE - im.height) // 2))
    out.save(OUT, quality=90, method=6)
    print('side_leaderboard', im.size)
    if console:
        # a little closer in, so it reads well small
        w = src.width
        m = round(w * 0.06)
        src.convert('RGB').crop((m, m, w - m, w - m)).resize((512, 512), Image.LANCZOS).save(console)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
