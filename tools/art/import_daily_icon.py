"""Khen's Daily Challenge calendar icon (crimson background) -> src/art/ui/side_daily.webp.

Usage: python3 tools/art/import_daily_icon.py "<path>/calendar.jpeg"
The flat background is keyed by colour, only where it connects to the image edge (the
icon's dark outline stops it), then the piece is trimmed and centred in a 256 px square.
"""
import os
import sys

import cv2
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'ui', 'side_daily.webp')
SIZE = 256
PAD = 6


def main(path: str) -> None:
    rgb = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    h, w = rgb.shape[:2]
    corners = np.concatenate([rgb[:20, :20].reshape(-1, 3), rgb[-20:, -20:].reshape(-1, 3)])
    bg = np.median(corners, axis=0)
    dist = np.sqrt(((rgb - bg) ** 2).sum(-1))
    near = (dist < 70).astype(np.uint8)
    n, labels = cv2.connectedComponents(near)
    edge = set(np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))) - {0}
    bgmask = np.isin(labels, list(edge))
    # soft edge: pixels just outside the keyed area fade by their colour distance
    ring = cv2.dilate(bgmask.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    alpha = np.where(bgmask, 0.0, 1.0)
    soft = ring & ~bgmask
    alpha[soft] = np.clip((dist[soft] - 30) / 90, 0, 1)
    rgba = np.dstack([rgb, alpha * 255]).astype(np.uint8)
    ys, xs = np.where(rgba[..., 3] > 40)
    rgba = rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    im = Image.fromarray(rgba)
    k = (SIZE - PAD * 2) / max(im.width, im.height)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    out = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    out.paste(im, ((SIZE - im.width) // 2, (SIZE - im.height) // 2), im)
    out.save(OUT, quality=90, method=6)
    print('side_daily', im.size)


if __name__ == '__main__':
    main(sys.argv[1])
