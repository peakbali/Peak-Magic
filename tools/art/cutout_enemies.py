"""Cut the AI enemy illustrations out of their plain grey backgrounds.

Usage:  python3 tools/art/cutout_enemies.py "<folder with the Gemini JPGs or enemy_<id>.png files>" [enemy_id ...]
Needs:  pip install numpy pillow opencv-python-headless

For each enemy it:
  1. fits a smooth model of the grey background (it has a soft vignette),
  2. flood-fills the background from the image border, plus large enclosed
     background pockets (between legs, under arms),
  3. peels off the light halo the generator paints outside the ink outline,
  4. gives the edge a 1 px anti-aliased alpha in the outline's own colour,
  5. trims to the figure, scales so the longest side is MAX_SIDE px and writes
     public/art/enemies/enemy_<id>.webp (with alpha).
"""

import os
import sys

import cv2
import numpy as np
from PIL import Image

MAX_SIDE = 1024
QUALITY = 92
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'art', 'enemies')

# Source file (as uploaded, prefix Gemini_Generated_Image_) for each enemy id in data/enemies.json.
SOURCES = {
    'grumpy_muffin': '9yztkb9yztkb9yzt.jpg',
    'sour_lemon_tart': 'mrjg1ymrjg1ymrjg.jpg',
    'runaway_roast': 'mrjg1ymrjg1ymrjg(1).jpg',
    'jelly_wobbler': 'mrjg1ymrjg1ymrjg(2).jpg',
    'head_chef_golem': 'mrjg1ymrjg1ymrjg(3).jpg',
    'cake_of_many_tiers': 'q9zb0gq9zb0gq9zb.jpg',
    'bobby': '1wvikl1wvikl1wvi.jpg',
    'bobby_angry': 'q0l3iuq0l3iuq0l3.jpg',
    'weeping_book_ghost': '1wvikl1wvikl1wvi(2).jpg',
    'floating_inkpot': '1wvikl1wvikl1wvi(4).jpg',
    'prankster_poltergeist': '1wvikl1wvikl1wvi(3).jpg',
    'grey_lady_of_the_stacks': 'co94emco94emco94.jpg',
    'animated_armor': 'co94emco94emco94(1).jpg',
    'rick': 'qri4dgqri4dgqri4.jpg',
    'thornback_boar': 'qri4dgqri4dgqri4(1).jpg',
    'whisper_moth_swarm': 'qri4dgqri4dgqri4(2).jpg',
    'mossy_grumblestump': 'qri4dgqri4dgqri4(3).jpg',
    'moonhowl_wolf': 'qri4dgqri4dgqri4(4).jpg',
    'thornqueen_spider': 'qri4dgqri4dgqri4(5).jpg',
    'acro': 'qri4dgqri4dgqri4(6).jpg',
    'cleverdore': 'qri4dgqri4dgqri4(7).jpg',
}

# Per-image tuning: (hard threshold, soft band) in colour distance from the background.
TUNE = {
    'grey_lady_of_the_stacks': (9, 22),
    'whisper_moth_swarm': (10, 24),
    'weeping_book_ghost': (10, 24),
    'rick': (10, 24),
}
DEFAULT_TUNE = (12, 26)
# How background-like an enclosed pocket must be to be cut out (fraction of the hard threshold).
POCKET = {'grey_lady_of_the_stacks': 0.95}
# Halo peeling: how many px (at 2048) to peel at most, and how much darker than the
# background a pixel may be and still count as halo.
PEEL_PX = 12
# ghosts paint a wide soft glow outside the outline; peel further on those
PEEL_PX_FOR = {'weeping_book_ghost': 44, 'rick': 34, 'prankster_poltergeist': 34}
PEEL_DARKER = {}


def fit_background(img: np.ndarray) -> np.ndarray:
    """Quadratic surface per channel fitted to border-ish grey pixels."""
    h, w, _ = img.shape
    small = cv2.resize(img, (256, 256), interpolation=cv2.INTER_AREA).astype(np.float32)
    yy, xx = np.mgrid[0:256, 0:256] / 255.0
    border = np.concatenate([small[:12].reshape(-1, 3), small[-12:].reshape(-1, 3), small[:, :12].reshape(-1, 3), small[:, -12:].reshape(-1, 3)])
    med = np.median(border, axis=0)
    cand = np.linalg.norm(small - med, axis=2) < 22
    X = np.stack([np.ones_like(xx), xx, yy, xx * xx, yy * yy, xx * yy], axis=-1)
    A = X[cand]
    model = np.zeros((256, 256, 3), np.float32)
    for c in range(3):
        coef, *_ = np.linalg.lstsq(A, small[..., c][cand], rcond=None)
        model[..., c] = X @ coef
    return cv2.resize(model, (w, h), interpolation=cv2.INTER_CUBIC)


def cutout(path: str, eid: str) -> Image.Image:
    img = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    h, w, _ = img.shape
    bg = fit_background(img)
    diff = np.linalg.norm(cv2.GaussianBlur(img, (0, 0), 1.6) - bg, axis=2)
    t0, t1 = TUNE.get(eid, DEFAULT_TUNE)

    # 1. background = low-diff pixels connected to the border
    low = (diff < t0).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(low, connectivity=4)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])))
    bgmask = np.isin(lab, [i for i in edge if i != 0])
    # 2. enclosed pockets: large, very flat, very background-like regions
    tight = (diff < t0 * POCKET.get(eid, 0.6)).astype(np.uint8)
    n2, lab2, stats2, _ = cv2.connectedComponentsWithStats(tight, connectivity=4)
    min_area = (h * w) * 0.0012
    for i in range(1, n2):
        if stats2[i, cv2.CC_STAT_AREA] > min_area:
            bgmask |= lab2 == i
    # drop specks of foreground floating in the background
    fg = (~bgmask).astype(np.uint8)
    n3, lab3, stats3, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
    if n3 > 1:
        biggest = stats3[1:, cv2.CC_STAT_AREA].max()
        for i in range(1, n3):
            x, y, bw, bh, area = stats3[i]
            touches_edge = x == 0 or y == 0 or x + bw >= w or y + bh >= h
            # tiny specks, and vignette corners / watermarks hugging the border
            if area < max(400, biggest * 0.002) or (touches_edge and area < biggest * 0.08):
                fg[lab3 == i] = 0
    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))

    # 3. peel the light halo the generator paints just outside the ink outline:
    #    repeatedly strip edge pixels that are as light as the background or lighter,
    #    stopping where the dark outline begins.
    lw = np.array([0.299, 0.587, 0.114], np.float32)
    light = (img @ lw) > (bg @ lw) - PEEL_DARKER.get(eid, 18)
    cross = cv2.getStructuringElement(cv2.MORPH_CROSS, (3, 3))
    k = max(3, round(PEEL_PX_FOR.get(eid, PEEL_PX) * max(h, w) / 2048))
    for _ in range(k):
        edge_px = (cv2.dilate(1 - fg, cross) > 0) & (fg > 0)
        rm = edge_px & light
        if not rm.any():
            break
        fg[rm] = 0

    # 4. crisp alpha with a 1 px anti-aliased edge; edge pixels take the colour of the
    #    figure just inside them (the ink line), so no grey or white rim is left.
    f = fg.astype(np.float32)
    sig = 0.6 * max(1.0, max(h, w) / 1024)
    alpha = np.clip(cv2.GaussianBlur(f, (0, 0), sig) * 2 - 0.5, 0, 1) * f + 0.0
    alpha = np.maximum(alpha, np.clip(cv2.GaussianBlur(f, (0, 0), sig) * 2 - 1.0, 0, 1))
    num = cv2.GaussianBlur(img * f[..., None], (0, 0), 1.5)
    den = cv2.GaussianBlur(f, (0, 0), 1.5)[..., None]
    inside = num / np.maximum(den, 1e-4)
    border = cv2.erode(fg, cross, iterations=2) == 0
    rgb = np.where((border & (fg > 0))[..., None], np.minimum(img, inside), img)
    rgba = np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8)

    # 5. trim with a small margin, scale down
    ys, xs = np.where(alpha > 0.04)
    pad = int(0.01 * max(h, w))
    y0, y1 = max(0, ys.min() - pad), min(h, ys.max() + pad + 1)
    x0, x1 = max(0, xs.min() - pad), min(w, xs.max() + pad + 1)
    out = Image.fromarray(rgba[y0:y1, x0:x1], 'RGBA')
    s = MAX_SIDE / max(out.size)
    if s < 1:
        out = out.resize((round(out.width * s), round(out.height * s)), Image.LANCZOS)
    return out


def main() -> None:
    src = sys.argv[1]
    only = set(sys.argv[2:])
    os.makedirs(OUT, exist_ok=True)
    # Files already named enemy_<id>.png (or .jpg/.webp), as the batch-2 prompts ask, are picked up too.
    jobs = {eid: os.path.join(src, 'Gemini_Generated_Image_' + name) for eid, name in SOURCES.items()}
    for f in sorted(os.listdir(src)):
        stem, ext = os.path.splitext(f)
        if stem.startswith('enemy_') and ext.lower() in ('.png', '.jpg', '.jpeg', '.webp'):
            jobs[stem[len('enemy_'):]] = os.path.join(src, f)
    for eid, path in jobs.items():
        if only and eid not in only:
            continue
        if not os.path.exists(path):
            continue
        out = cutout(path, eid)
        dst = os.path.join(OUT, f'enemy_{eid}.webp')
        out.save(dst, 'WEBP', quality=QUALITY, method=6, alpha_quality=90)
        print(f'{eid:26s} {out.size[0]:4d}x{out.size[1]:<4d} {os.path.getsize(dst) // 1024:4d} KB')


if __name__ == '__main__':
    main()
