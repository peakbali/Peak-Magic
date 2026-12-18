"""Keys Khen's main menu frame art (project folder "Main menu UI/", flat hot pink
background, 2026-12-18) into src/art/ui/menu_*.webp.

Usage: python3 tools/art/import_menu_frame.py "<Main menu UI folder>"

  (1) menu_top_bar   dark rounded plate with a bronze rim: the top header bar (9-slice)
  (2) menu_line      thin gold line with a small flourish: under the top header
  (3) menu_glow      soft gold light strip: behind the selected nav tab
  (4) nav_tab_off    worn bronze square tab box (9-slice)
  (5) nav_tab_on     polished gold square tab box, selected (9-slice)
  (6) not imported   gold rail with a diamond boss (a spare line; the nav frame has its own top edge)
  (7) nav_frame      ornate carved frame: the bottom nav bar (9-slice)

Solid pieces are trimmed at alpha 128 (glow/JPEG noise would push them off centre).
The glow is rebuilt from the green channel (magenta has none), so it keeps no pink.
"""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from import_ui_art import trim  # noqa: E402

KEY = np.array([254, 0, 124], np.float32)  # Gemini's hot pink canvas (not pure magenta)


def key_pink(rgb: np.ndarray) -> np.ndarray:
    """RGBA with the hot pink canvas transparent and un-mixed from soft edges.
    The canvas has blue well above green; the bronze, gold and dark paint never do."""
    f = rgb.astype(np.float32)
    s = f[..., 2] - f[..., 1]  # 124 on the canvas, <= ~0 on the paint
    k = np.clip((s - 12) / 100, 0, 1)
    a = 1 - k
    paint = np.clip((f - k[..., None] * KEY) / np.maximum(a[..., None], 1e-3), 0, 255)
    alpha = np.where(a < 0.06, 0, a)
    return np.dstack([paint, alpha * 255]).astype(np.uint8)

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'ui')

# file number -> (name, output height in px)
PIECES = {
    1: ('menu_top_bar', 160),
    2: ('menu_line', 48),
    4: ('nav_tab_off', 256),
    5: ('nav_tab_on', 256),
    7: ('nav_frame', 256),
}


def solid(path: str, h: int) -> Image.Image:
    rgb = np.asarray(Image.open(path).convert('RGB'))
    rgba = key_pink(rgb)
    # the selected tab's painted halo is pink-tinted gold: drop it (the game draws its own glow)
    f = rgb.astype(np.int32)
    halo = (f[..., 0] - f[..., 1] > 85) & (f[..., 2] > f[..., 1] - 25)
    rgba[..., 3] = np.where(halo, 0, rgba[..., 3])
    rgba = trim(rgba, 128).copy()
    rgba[..., 3] = np.where(rgba[..., 3] < 128, 0, rgba[..., 3])
    im = Image.fromarray(rgba)
    return im.resize((round(im.width * h / im.height), h), Image.LANCZOS)


def glow(path: str) -> Image.Image:
    f = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    g = f[..., 1]
    a = np.clip((g - 20) / 215, 0, 1) ** 1.2
    # warm gold that turns cream in the bright core
    t = np.clip(a, 0, 1)
    rgb = np.dstack([np.full_like(t, 255), 170 + 80 * t, 70 + 170 * t])
    rgba = np.dstack([rgb, a * 255]).astype(np.uint8)
    rgba = trim(rgba, 6)
    im = Image.fromarray(rgba)
    return im.resize((1024, round(im.height * 1024 / im.width)), Image.LANCZOS)


def main(folder: str) -> None:
    src = lambda i: os.path.join(folder, f'Gemini_Generated_Image({i}).jpeg')  # noqa: E731
    out = {name: solid(src(i), h) for i, (name, h) in PIECES.items()}
    out['menu_glow'] = glow(src(3))
    for name, im in out.items():
        p = os.path.join(OUT, f'{name}.webp')
        im.save(p, quality=90, method=6)
        print(name, im.size, os.path.getsize(p))


if __name__ == '__main__':
    main(sys.argv[1])
