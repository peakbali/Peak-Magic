"""Make the loading screen's picture from Khen's video (1000298028.mp4, 2026-12-26).

Usage:  python3 tools/art/import_loading_art.py <video.mp4>

The video is 2.8 MB and jumps where it repeats, so the game doesn't play it.
This writes public/art/loading_sky.webp (about 32 KB): the painting without its
moving stars and mist (each pixel's 20th percentile over time). It also prints
where the video's bright stars shone, in % of the picture, for the STARS list in
index.html, which twinkles them with CSS.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

W, H = 720, 1280
SKY_END = 930  # below this row is mountain
OUT = Path(__file__).resolve().parents[2] / "public/art/loading_sky.webp"

raw = subprocess.run(
    ["ffmpeg", "-v", "error", "-i", sys.argv[1], "-vf", f"fps=6,scale={W}:{H}",
     "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
    check=True, capture_output=True,
).stdout
frames = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3)

k = len(frames) // 5
plate = np.partition(frames, k, axis=0)[k]
Image.fromarray(plate).save(OUT, quality=90, method=6)

glow = frames.max(axis=(0, 3)).astype(np.int16) - plate.max(axis=2)
glow[SKY_END:] = 0
stars = []
while len(stars) < 70:
    y, x = np.unravel_index(glow.argmax(), glow.shape)
    glow[max(0, y - 22):y + 22, max(0, x - 22):x + 22] = 0
    px, py = float(x) * 100 / W, float(y) * 100 / H
    # the castle's windows and spires are not stars
    if not (26 < px < 78 and py > 53.5):
        stars.append([round(px, 1), round(py, 1)])
print(OUT.stat().st_size, "bytes;", len(stars), "stars")
print(stars)
