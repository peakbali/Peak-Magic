"""Keys Khen's Rival Duel art (pink or magenta canvas) into the game.

Usage: python3 tools/art/import_rival_art.py "<ENEMIES ART folder>" <spirit.jpg>
  - the 4 house masters -> public/art/enemies/enemy_rival_<house>.webp (full figures, longest side 1024)
  - the Spirit flame -> src/art/ui/icon_spirit.webp (256 px square)
The canvas colour is read from the corners; alpha comes from the colour distance
to it (and how far blue sits above green, which only the canvas does), and soft edges are un-mixed from the canvas so no pink fringe is left.
"""
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
MASTERS = {
    'huffleball': 'Gemini_Generated_Image_0f4631eaafdeb022(1).jpeg',
    'griffindale': 'Gemini_Generated_Image_0f4631eaafdeb022(2).jpeg',
    'slytherwyn': 'Gemini_Generated_Image_0f4631eaafdeb022(3).jpeg',
    'ravencrest': 'Gemini_Generated_Image_0f4631eaafdeb022.jpeg',
}


def key(rgb: np.ndarray, near: float = 60, far: float = 150) -> np.ndarray:
    f = rgb.astype(np.float32)
    c = np.concatenate([f[:24, :24].reshape(-1, 3), f[:24, -24:].reshape(-1, 3), f[-24:, :24].reshape(-1, 3), f[-24:, -24:].reshape(-1, 3)])
    bg = np.median(c, axis=0)
    d = np.sqrt(((f - bg) ** 2).sum(-1))
    a = np.clip((d - near) / (far - near), 0, 1)
    # paint never has blue that far above green the way the canvas does: reds and navy stay solid
    s, s0 = f[..., 2] - f[..., 1], bg[2] - bg[1]
    a = np.maximum(a, 1 - np.clip((s - 12) / max(1.0, s0 - 24), 0, 1))
    paint = np.clip((f - (1 - a[..., None]) * bg) / np.maximum(a[..., None], 1e-3), 0, 255)
    a = np.where(a < 0.05, 0, a)
    return np.dstack([paint, a * 255]).astype(np.uint8)


def trim(rgba: np.ndarray, level: int = 40) -> np.ndarray:
    ys, xs = np.where(rgba[..., 3] > level)
    return rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def main(folder: str, spirit: str) -> None:
    for house, name in MASTERS.items():
        im = Image.fromarray(trim(key(np.asarray(Image.open(os.path.join(folder, name)).convert('RGB')))))
        k = 1024 / max(im.size)
        if k < 1:
            im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        out = os.path.join(ROOT, 'public', 'art', 'enemies', f'enemy_rival_{house}.webp')
        im.save(out, quality=90, method=6)
        print(house, im.size)
    im = Image.fromarray(trim(key(np.asarray(Image.open(spirit).convert('RGB')))))
    size, pad = 256, 6
    k = (size - pad * 2) / max(im.size)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    sq = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    sq.paste(im, ((size - im.width) // 2, (size - im.height) // 2), im)
    sq.save(os.path.join(ROOT, 'src', 'art', 'ui', 'icon_spirit.webp'), quality=90, method=6)
    print('spirit', im.size)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
