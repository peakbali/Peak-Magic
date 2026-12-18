"""Cuts the flame out of the Burn status tile (src/art/ui/icon_burn.webp) -> src/art/ui/fx_flame.webp.

The tile's brown plate and frame go transparent; only the bright flame stays (Khen
2026-12-18: the Daily button's streak shows the bare fire, no box).
Usage: python3 tools/art/cut_burn_flame.py
"""
import os

import numpy as np
from PIL import Image, ImageFilter

UI = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'ui')
SIZE = 128


def main() -> None:
    im = Image.open(os.path.join(UI, 'icon_burn.webp')).convert('RGBA')
    f = np.asarray(im).astype(np.float32)
    r, g, b = f[..., 0], f[..., 1], f[..., 2]
    # the plate is dark brown; the flame is bright orange and yellow
    lum = 0.3 * r + 0.55 * g + 0.15 * b
    a = np.clip((lum - 88) / 35, 0, 1) * np.clip((r - b - 52) / 40, 0, 1)
    # drop the frame: nothing within 12% of the tile edge
    h, w = a.shape
    m = int(w * 0.12)
    a[:m, :] = 0
    a[-m:, :] = 0
    a[:, :m] = 0
    a[:, -m:] = 0
    alpha = Image.fromarray((a * f[..., 3]).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
    out = Image.fromarray(f[..., :3].astype(np.uint8)).convert('RGBA')
    out.putalpha(alpha)
    box = out.getbbox()
    out = out.crop(box)
    k = (SIZE - 4) / max(out.size)
    out = out.resize((round(out.width * k), round(out.height * k)), Image.LANCZOS)
    sq = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    sq.paste(out, ((SIZE - out.width) // 2, (SIZE - out.height) // 2), out)
    sq.save(os.path.join(UI, 'fx_flame.webp'), quality=92, method=6)
    print('fx_flame', out.size)


if __name__ == '__main__':
    main()
