"""Cut the AI material icons out of their glowing tile backgrounds.

Usage:  python3 tools/art/cutout_materials.py "<MATERIAL ART folder>" [out_dir]
Needs:  pip install numpy pillow opencv-python-headless

The Gemini icons sit on a dark tile with a soft coloured glow (some with a
rounded white frame). For each one it:
  1. runs GrabCut at 768 px, seeded with the outer ring as background and the
     middle as probable foreground,
  2. keeps the biggest piece plus pieces close to it (steam, sparkles, drips),
     fills holes, and snaps the edge out to the dark ink outline,
  3. upscales the mask to full size with a 1 px anti-aliased edge,
  4. trims, pads to a square with a small margin and writes a 384 px WebP to
     src/art/materials/mat_<id>.webp (with alpha).
"""

import os
import sys

import cv2
import numpy as np
from PIL import Image

SIZE = 384
# glow peeling (at the 768 px working size): brighter than this, smoother than that
PEEL_LUM = 45
PEEL_GRAD = 14
PEEL_STEPS = 260
# icons whose glow has painted ripples or sparkles in it
PEEL_GRAD_FOR: dict = {}
# icons whose glow colour differs from the object: also peel glow-coloured pixels
# ... and whose glow has a whitish centre and a dark vignette (not for white or silver objects)
# minimum glow saturation per icon (raise it for warm-lit white or silver objects)
PEEL_SAT: dict = {}
PEEL_WHITE = {'owl_quill', 'river_reed', 'house_thread_huffleball'}
PEEL_HUE = {'owl_quill': 170, 'river_reed': 90, 'house_thread_huffleball': 24}  # OpenCV hue, 0-180
WORK = 768
# enclosed background (inside a ring or a U shape): discs (x, y, radius as fractions) that are surely background
HOLE_SEEDS: dict = {}
# parts GrabCut drops (a cork, a wooden handle): discs (x, y, radius as fractions) that are surely foreground
FG_SEEDS: dict = {}
# icons on a plain flat background: enclosed patches of that colour are cut out too
FLAT_BG: set = set()
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'materials')

# Uploaded file (prefix Gemini_Generated_Image_ dropped) -> material id, matched by looking at each image.
SOURCES = {
    '90q78c90q78c90q7 (1)': 'house_thread_slytherwyn',
    '90q78c90q78c90q7 (2)': 'hourglass_sand',
    '90q78c90q78c90q7 (3)': 'starless_shard',
    '90q78c90q78c90q7 (4)': 'moonsilver',
    '90q78c90q78c90q7': 'house_thread_huffleball',
    'vzihfavzihfavzih(1)': 'dragon_pepper',
    'vzihfavzihfavzih(2)': 'river_reed',
    'vzihfavzihfavzih(3)': 'iron_ore',
    'vzihfavzihfavzih(4)': 'clay_clump',
    'vzihfavzihfavzih(5)': 'breeze_feather',
    'vzihfavzihfavzih(6)': 'cloud_fluff',
    'vzihfavzihfavzih(7)': 'sun_honey',
    'vzihfavzihfavzih(8)': 'glow_crystal',
    'vzihfavzihfavzih': 'dew_pearl',
    'xl5shuxl5shuxl5s(1)': 'shade_moss',
    'xl5shuxl5shuxl5s(2)': 'heartwood_sap',
    'xl5shuxl5shuxl5s(3)': 'mandrake_root',
    'xl5shuxl5shuxl5s(4)': 'owl_quill',
    'xl5shuxl5shuxl5s(5)': 'dream_dust',
    'xl5shuxl5shuxl5s(6)': 'house_thread_griffindale',
    'xl5shuxl5shuxl5s(7)': 'house_thread_ravencrest',
    'xl5shuxl5shuxl5s': 'night_ink',
    'mat_ember_coal': 'ember_coal',
}


def find(folder: str, stem: str) -> str:
    for name in (f'Gemini_Generated_Image_{stem}.jpg', f'{stem}.jpg',
                 f'Gemini_Generated_Image_{stem}.jpeg', f'{stem}.jpeg'):
        p = os.path.join(folder, name)
        if os.path.exists(p):
            return p
    raise FileNotFoundError(stem)


def cutout(path: str, mid: str = '') -> Image.Image:
    full = np.asarray(Image.open(path).convert('RGB'))
    H, W, _ = full.shape
    img = cv2.resize(full, (WORK, WORK), interpolation=cv2.INTER_AREA)
    bgr = img[..., ::-1].copy()

    # 1. GrabCut: outer ring is background, a central disc probable foreground
    mask = np.full((WORK, WORK), cv2.GC_PR_BGD, np.uint8)
    yy, xx = np.mgrid[0:WORK, 0:WORK]
    r = np.hypot(xx - WORK / 2, yy - WORK / 2) / (WORK / 2)
    mask[r < 0.55] = cv2.GC_PR_FGD
    ring = int(WORK * 0.06)
    mask[:ring] = mask[-ring:] = cv2.GC_BGD
    mask[:, :ring] = mask[:, -ring:] = cv2.GC_BGD
    for fx, fy, fr in HOLE_SEEDS.get(mid, ()):
        mask[np.hypot(xx - fx * WORK, yy - fy * WORK) < fr * WORK] = cv2.GC_BGD
    for fx, fy, fr in FG_SEEDS.get(mid, ()):
        mask[np.hypot(xx - fx * WORK, yy - fy * WORK) < fr * WORK] = cv2.GC_FGD
    bgm = np.zeros((1, 65), np.float64)
    fgm = np.zeros((1, 65), np.float64)
    cv2.grabCut(bgr, mask, None, bgm, fgm, 6, cv2.GC_INIT_WITH_MASK)
    fg = np.isin(mask, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8)

    # 2. biggest piece + nearby pieces, holes filled
    fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
    if n > 1:
        big = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        near = cv2.dilate((lab == big).astype(np.uint8), np.ones((25, 25), np.uint8))
        keep = np.zeros_like(fg)
        for i in range(1, n):
            area = stats[i, cv2.CC_STAT_AREA]
            if i == big or (area > 60 and (near & (lab == i)).any()):
                keep[lab == i] = 1
        fg = keep
    cnts, _ = cv2.findContours(fg, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    filled = np.zeros_like(fg)
    cv2.drawContours(filled, cnts, -1, 1, thickness=cv2.FILLED)
    fg = filled
    if mid in FLAT_BG:
        # plain background showing between branches: pixels of the corner colour in smooth areas
        corner = np.median(np.concatenate([img[:20, :20].reshape(-1, 3), img[:20, -20:].reshape(-1, 3)]), 0)
        near = np.abs(img.astype(np.int16) - corner.astype(np.int16)).max(2) < 34
        lum0 = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.float32)
        g0 = np.hypot(cv2.Sobel(lum0, cv2.CV_32F, 1, 0), cv2.Sobel(lum0, cv2.CV_32F, 0, 1))
        flat = (near & (cv2.GaussianBlur(g0, (0, 0), 2) < 40)).astype(np.uint8)
        n, lab, st, _ = cv2.connectedComponentsWithStats(flat, connectivity=4)
        for i in range(1, n):
            if st[i, cv2.CC_STAT_AREA] > 40:
                fg[lab == i] = 0
    # peel the coloured glow GrabCut sometimes keeps: strip edge pixels that are
    # smooth and not ink-dark, stopping at the black outline
    lum = img.astype(np.float32) @ np.array([0.299, 0.587, 0.114], np.float32)
    sm = cv2.GaussianBlur(lum, (0, 0), 1.5)
    grad = np.hypot(cv2.Sobel(sm, cv2.CV_32F, 1, 0), cv2.Sobel(sm, cv2.CV_32F, 0, 1))
    glow = (lum > PEEL_LUM) & (cv2.GaussianBlur(grad, (0, 0), 2) < PEEL_GRAD_FOR.get(mid, PEEL_GRAD))
    if mid in PEEL_HUE:
        hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV).astype(np.float32)
        hue = PEEL_HUE[mid]
        dh = np.abs(hsv[..., 0] - hue)
        dh = np.minimum(dh, 180 - dh)
        smooth = cv2.GaussianBlur(grad, (0, 0), 2) < PEEL_GRAD
        # glow-coloured pixels; for PEEL_WHITE also its whitish centre and the smooth dark vignette
        glow |= (dh < 14) & (hsv[..., 1] > PEEL_SAT.get(mid, 30)) & (lum > PEEL_LUM)
        if mid in PEEL_WHITE:
            glow |= ((lum > 150) & (hsv[..., 1] < 90)) | smooth
    cross = cv2.getStructuringElement(cv2.MORPH_CROSS, (3, 3))
    for _ in range(PEEL_STEPS):
        edge = (cv2.dilate(1 - fg, cross) > 0) & (fg > 0)
        rm = edge & glow
        if not rm.any():
            break
        fg[rm] = 0
    fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
    if n > 2:
        big = stats[1:, cv2.CC_STAT_AREA].max()
        for i in range(1, n):
            if stats[i, cv2.CC_STAT_AREA] < big * 0.01:
                fg[lab == i] = 0
    # snap out to the ink line: grow 2 px into dark pixels only
    dark = lum < 70
    for _ in range(2):
        grow = cv2.dilate(fg, np.ones((3, 3), np.uint8))
        fg = np.where((grow > 0) & dark, 1, fg).astype(np.uint8)

    # 3. full-size soft mask
    m = cv2.resize(fg.astype(np.float32), (W, H), interpolation=cv2.INTER_LINEAR)
    m = cv2.GaussianBlur(m, (0, 0), 1.2)
    alpha = np.clip((m - 0.5) * 2.2 + 0.5, 0, 1)
    rgba = np.dstack([full, (alpha * 255).astype(np.uint8)])

    # 4. trim, pad square, scale
    ys, xs = np.where(alpha > 0.04)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    crop = rgba[y0:y1, x0:x1]
    side = int(max(crop.shape[:2]) * 1.06)
    sq = np.zeros((side, side, 4), np.uint8)
    oy, ox = (side - crop.shape[0]) // 2, (side - crop.shape[1]) // 2
    sq[oy:oy + crop.shape[0], ox:ox + crop.shape[1]] = crop
    out = Image.fromarray(sq, 'RGBA').resize((SIZE, SIZE), Image.LANCZOS)
    return out


def main() -> None:
    only = set(sys.argv[3:])
    src = sys.argv[1]
    out_dir = sys.argv[2] if len(sys.argv) > 2 else OUT
    os.makedirs(out_dir, exist_ok=True)
    for stem, mid in SOURCES.items():
        if only and mid not in only:
            continue
        out = cutout(find(src, stem), mid)
        dst = os.path.join(out_dir, f'mat_{mid}.webp')
        out.save(dst, 'WEBP', quality=90, method=6, alpha_quality=90)
        print(f'{mid:28s} {os.path.getsize(dst) // 1024:4d} KB')


if __name__ == '__main__':
    main()
