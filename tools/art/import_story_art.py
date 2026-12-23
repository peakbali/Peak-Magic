"""Imports Khen's storyline art (2026-12-22): Year bosses, battle backgrounds and maps.

Usage:  python3 tools/art/import_story_art.py "<ENEMIES ART folder>" [name ...]
Needs:  pip install numpy pillow opencv-python-headless

The folder holds one subfolder per Year (or CLEVERDORE) and storyline. Writes
  public/art/enemies/enemy_<boss>_<story>[_angry|_angry2].webp   cut out of the hot pink canvas
  public/art/backgrounds/bg_[boss_]act<n>|finale_<story>.webp    1536 px wide, bottom faded for the HUD
  public/art/backgrounds/bg_map_act<n>|finale_<story>.webp       laid out for the tall map sheet
and data/story_art.json, the list of names the game may load (src/ui/storyArt.ts).
Anything not listed there keeps the original painting (all of The Stolen Crests does).
"""

import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
import prepare_backgrounds as pb  # noqa: E402

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
P = 'Gemini_Generated_Image'
Y1, Y2, Y3, C = 'YEAR 1', 'YEAR 2', 'YEAR 3', 'CLEVERDORE'
# name (without the story) -> (Year folder, file) for each storyline
SOURCES = {
    'exam': ('EXAM', {
        'bg_map_act1': (Y1, '_ee0dc5a702f760f9'), 'bg_act1': (Y1, '_ee0dc5a702f760f9(1)'), 'bg_boss_act1': (Y1, '_cfc4ae2425f80d6d'),
        'enemy_bobby': (Y1, '_d2bd23b869eab3c5'), 'enemy_bobby_angry': (Y1, '_d34fb2a8055569e6'),
        # no Year 2 map yet: the folder has the Year 1 kitchen a second time instead
        'bg_act2': (Y2, '_c3ef8fc53ee8a037'), 'bg_boss_act2': (Y2, '_c3ef8fc53ee8a037(2)'),
        'enemy_rick': (Y2, '_c3ef8fc53ee8a037(1)'), 'enemy_rick_angry': (Y2, '_e05c767911afa2d4'),
        'bg_map_act3': (Y3, '_6e160e7307a2a671'), 'bg_act3': (Y3, '_6e160e7307a2a671(1)'), 'bg_boss_act3': (Y3, '_6e160e7307a2a671(3)'),
        'enemy_acro': (Y3, '_6e160e7307a2a671(2)'), 'enemy_acro_angry': (Y3, '_e08ffd161c1e97f1'),
        'bg_map_finale': (C, '_59837b2edc394251'), 'bg_finale': (C, '_59837b2edc394251(1)'),
        'enemy_cleverdore': (C, '_59837b2edc394251(2)'), 'enemy_cleverdore_angry': (C, '_afb310bf6994e50b'), 'enemy_cleverdore_angry2': (C, '_afb310bf6994e50b(1)'),
    }),
    'star': ('STAR', {
        'bg_map_act1': (Y1, '_3ec7e7719e18c1f3'), 'bg_act1': (Y1, '_3ec7e7719e18c1f3(1)'), 'bg_boss_act1': (Y1, '_3ec7e7719e18c1f3(3)'),
        'enemy_bobby': (Y1, '_16b402488993caf9'), 'enemy_bobby_angry': (Y1, '_16b402488993caf9(1)'),
        'bg_map_act2': (Y2, '_255b7c8dee623e01'), 'bg_act2': (Y2, '_255b7c8dee623e01(1)'), 'bg_boss_act2': (Y2, '_255b7c8dee623e01(3)'),
        'enemy_rick': (Y2, '_255b7c8dee623e01(2)'),
        'bg_map_act3': (Y3, '(8)'), 'bg_act3': (Y3, '(9)'),
        'enemy_acro': (Y3, '(11)'), 'enemy_acro_angry': (Y3, '(10)'),
        'bg_map_finale': (C, '_bbfad4305a8fb178'), 'bg_finale': (C, '_bbfad4305a8fb178(1)'),
        'enemy_cleverdore': (C, '_bbfad4305a8fb178(2)'), 'enemy_cleverdore_angry': (C, '_bbfad4305a8fb178(3)'), 'enemy_cleverdore_angry2': (C, '_bbfad4305a8fb178(4)'),
    }),
    'ghosts': ('GHOST', {
        'bg_map_act1': (Y1, '_0b705d7f60b3cf67(4)'), 'bg_act1': (Y1, '_0b705d7f60b3cf67'), 'bg_boss_act1': (Y1, '_0b705d7f60b3cf67(3)'),
        'enemy_bobby': (Y1, '_0b705d7f60b3cf67(1)'), 'enemy_bobby_angry': (Y1, '_0b705d7f60b3cf67(2)'),
        'bg_map_act2': (Y2, '_46b8f606fb74e640'), 'bg_act2': (Y2, '_46b8f606fb74e640(1)'), 'bg_boss_act2': (Y2, '_46b8f606fb74e640(3)'),
        'enemy_rick': (Y2, '_46b8f606fb74e640(2)'), 'enemy_rick_angry': (Y2, '_44524e3caaecfc8d'),
        'bg_map_act3': (Y3, '_30c528f97ee5d3f4'), 'bg_act3': (Y3, '_30c528f97ee5d3f4(1)'), 'bg_boss_act3': (Y3, '_30c528f97ee5d3f4(3)'),
        'enemy_acro': (Y3, '_30c528f97ee5d3f4(2)'), 'enemy_acro_angry': (Y3, '_9c0f1cbf8fa8a1d4'),
        'bg_map_finale': (C, '_eae0dc860ebfaca5'), 'bg_finale': (C, '_eae0dc860ebfaca5(1)'),
        'enemy_cleverdore': (C, '_eae0dc860ebfaca5(2)'), 'enemy_cleverdore_angry': (C, '_9fd5fe41d7c606ab'), 'enemy_cleverdore_angry2': (C, '_92a65c3d1ec8b7d2'),
    }),
}


# drawn with a pale sticker rim outside the ink line
RIMMED = {'enemy_bobby_star_angry', 'enemy_acro_star_angry'}


def story_name(name: str, story: str) -> str:
    """bg_act1 -> bg_act1_star; enemy_bobby_angry -> enemy_bobby_star_angry."""
    for v in ('_angry2', '_angry'):
        if name.endswith(v):
            return f'{name[: -len(v)]}_{story}{v}'
    return f'{name}_{story}'


def cutout(path: str, peel_rim: bool = False, solid: tuple[float, float, float, float] | None = None) -> Image.Image:
    """Un-mixes the figure from the hot pink canvas, so glows and soft edges keep their own colour.

    solid: a box (x0, y0, x1, y1, as shares of the canvas) where magenta, bluer than the canvas, is paint.
    """
    f = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    h, w, _ = f.shape
    bg = np.median(np.concatenate([f[:24].reshape(-1, 3), f[-24:].reshape(-1, 3)]), axis=0)
    r, g, b = f[..., 0], f[..., 1], f[..., 2]
    # share of canvas in each pixel: only pink has red far above green AND blue above green
    k = np.clip(np.minimum((r - g) / (bg[0] - bg[1]), (b - g) / (bg[2] - bg[1])), 0, 1)
    k = np.clip((k - 0.03) / 0.9, 0, 1)
    if solid:
        x0, y0, x1, y1 = (round(v * n) for v, n in zip(solid, (w, h, w, h)))
        k[y0:y1, x0:x1][(b > 0.62 * r)[y0:y1, x0:x1]] = 0
    # paint far from any canvas is solid, whatever its colour (peppermints, purple magic)
    s = max(h, w) / 2048
    seed = cv2.morphologyEx((k > 0.5).astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    near = cv2.dilate(seed, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(90 * s) | 1,) * 2))
    k *= near
    a = 1 - k
    a[a < 0.06] = 0
    rgb = np.clip((f - k[..., None] * bg) / np.maximum(a[..., None], 1e-3), 0, 255)
    # drop stray specks
    n, lab, st, _ = cv2.connectedComponentsWithStats((a > 0.1).astype(np.uint8), connectivity=8)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] < 60 * s * s:
            a[lab == i] = 0
    if peel_rim:
        a = peel(a, rgb, s)
    ys, xs = np.where(a > 0.15)
    p = 6
    y0, y1, x0, x1 = max(0, ys.min() - p), ys.max() + p, max(0, xs.min() - p), xs.max() + p
    im = Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8)[y0:y1, x0:x1])
    q = 1024 / max(im.size)
    return im.resize((round(im.width * q), round(im.height * q)), Image.LANCZOS) if q < 1 else im


def peel(a: np.ndarray, rgb: np.ndarray, s: float) -> np.ndarray:
    """Strips the pale sticker rim outside the ink line, working inwards until the ink."""
    pale = (rgb.min(-1) > 70) & (rgb.max(-1) - rgb.min(-1) < 70)
    fg = (a > 0.08).astype(np.uint8)
    cross = cv2.getStructuringElement(cv2.MORPH_CROSS, (3, 3))
    for _ in range(max(8, round(34 * s))):
        rm = (cv2.dilate(1 - fg, cross) > 0) & (fg > 0) & (pale | (a < 0.5))
        if not rm.any():
            break
        fg[rm] = 0
    soft = np.clip(cv2.GaussianBlur(fg.astype(np.float32), (0, 0), 1.2) * 2 - 0.6, 0, 1)
    return np.minimum(a, soft)


def battle(path: str) -> Image.Image:
    """Like prepare_backgrounds.py, always with the combat fade."""
    return pb.prepare(path, 'bg_act')


# The Year maps: a 366 x 1504 design-px sheet (MapScene.ts), so the painting is shown by its
# middle, stretched a little taller, and its own paper goes on above it (the boss sits there).
SHEET_W, SHEET_H = 900, 3698
SHOW = 0.62  # share of the painting's width that stays
TALL = 1.14


def year_map(path: str) -> Image.Image:
    im = Image.open(path).convert('RGB')
    x0 = round(im.width * (1 - SHOW) / 2)
    im = im.crop((x0, 0, im.width - x0, im.height))
    ph = round(im.height * SHEET_W / im.width * TALL)
    art = np.asarray(im.resize((SHEET_W, ph), Image.LANCZOS)).astype(np.float32)
    # the sheet's paper: the painting's lightest common tone
    flat = art.reshape(-1, 3)
    lum = flat.mean(1)
    paper = np.median(flat[lum > np.percentile(lum, 60)], axis=0)
    out = np.empty((SHEET_H, SHEET_W, 3), np.float32)
    out[:] = paper
    top = SHEET_H - ph
    fade = np.ones((ph, 1, 1), np.float32)
    n = 420
    t = np.linspace(0, 1, n)
    fade[:n, 0, 0] = t * t * (3 - 2 * t)
    out[top:] = art * fade + paper * (1 - fade)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def finale_map(path: str) -> Image.Image:
    im = Image.open(path).convert('RGB')
    a = np.asarray(im.resize((1200, round(im.height * 1200 / im.width)), Image.LANCZOS)).astype(np.float32)
    # the title and the boss name sit on the top: the tower fades into its paper there
    paper = np.median(a[:, :40].reshape(-1, 3), axis=0)
    y = np.linspace(0, 1, len(a))[:, None, None]
    k = np.clip((y - 0.16) / 0.3, 0, 1)
    k = 0.12 + 0.88 * k * k * (3 - 2 * k)
    return Image.fromarray((a * k + paper * (1 - k)).astype(np.uint8))


def make(job: tuple[str, str, str]) -> str:
    name, base, path = job
    enemy = base.startswith('enemy_')
    if enemy:
        im = cutout(path, name in RIMMED)
    elif base == 'bg_map_finale':
        im = finale_map(path)
    else:
        im = year_map(path) if base.startswith('bg_map') else battle(path)
    dst = os.path.join(ROOT, 'public', 'art', 'enemies' if enemy else 'backgrounds', f'{name}.webp')
    im.save(dst, 'WEBP', quality=90 if enemy else 80, method=6)
    return f'{name:34s} {im.width}x{im.height} {os.path.getsize(dst) // 1024:4d} KB'


def main() -> None:
    src, only = sys.argv[1], set(sys.argv[2:])
    jobs = [
        (story_name(base, story), base, os.path.join(src, f'{year} - {folder}', f'{P}{f}.jpeg'))
        for story, (folder, files) in SOURCES.items()
        for base, (year, f) in files.items()
    ]
    with ProcessPoolExecutor(max(1, (os.cpu_count() or 2) - 1)) as ex:
        for line in ex.map(make, [j for j in jobs if not only or j[0] in only]):
            print(line, flush=True)
    with open(os.path.join(ROOT, 'data', 'story_art.json'), 'w') as fh:
        json.dump(sorted(j[0] for j in jobs), fh, indent=1)
        fh.write('\n')


if __name__ == '__main__':
    main()
