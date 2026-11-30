"""Optimise the background paintings for phones.

Usage:  python3 tools/art/prepare_backgrounds.py "<folder with the uploaded backgrounds>"
Needs:  pip install numpy pillow

Takes every bg_*.png / bg_*.jpg / bg_*.png.jpg in the folder, and writes
public/art/backgrounds/<name>.webp at full source width (1536 px).

Combat and boss backgrounds get the bottom of the picture faded to near-black,
because (a) the cards and the HUD sit there and need a calm backdrop, and
(b) the AI copied the reference screenshots and painted empty card slots and
dark silhouettes into that strip.
"""

import os
import re
import sys

import numpy as np
from PIL import Image

WIDTH = 1536  # source size; on a 1080p phone the background is drawn ~1350 px wide
QUALITY = 82
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'art', 'backgrounds')

# Fraction of the image height where the fade to dark starts and where it is complete.
FADE_FROM, FADE_TO = 0.72, 0.8
FADE_COLOR = np.array([11, 8, 6], np.float32)  # matches the game's clear colour 0x0b0806


def is_combat(name: str) -> bool:
    return name.startswith('bg_act') or name.startswith('bg_boss') or name == 'bg_finale'


def prepare(path: str, name: str) -> Image.Image:
    im = Image.open(path).convert('RGB')
    h = round(im.height * WIDTH / im.width)
    im = im.resize((WIDTH, h), Image.LANCZOS)
    if is_combat(name):
        a = np.asarray(im).astype(np.float32)
        y = np.linspace(0, 1, h)[:, None, None]
        t = np.clip((y - FADE_FROM) / (FADE_TO - FADE_FROM), 0, 1)
        t = t * t * (3 - 2 * t)  # smoothstep
        a = a * (1 - t * 0.96) + FADE_COLOR * t * 0.96
        im = Image.fromarray(a.astype(np.uint8))
    return im


def main() -> None:
    src = sys.argv[1]
    os.makedirs(OUT, exist_ok=True)
    for f in sorted(os.listdir(src)):
        m = re.match(r'^(bg_[a-z0-9_]+?)(\.png|\.jpe?g)+$', f, re.I)
        if not m:
            continue
        name = m.group(1).lower()
        im = prepare(os.path.join(src, f), name)
        dst = os.path.join(OUT, f'{name}.webp')
        im.save(dst, 'WEBP', quality=QUALITY, method=6)
        print(f'{name:18s} {im.width}x{im.height} {os.path.getsize(dst) // 1024:4d} KB')


if __name__ == '__main__':
    main()
