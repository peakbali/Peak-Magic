"""Turn the AI-painted UI pieces (project folder "UI ART/") into game textures.

Usage:  python3 tools/art/import_ui_art.py "<UI ART folder>" [out_dir]

Writes src/art/ui/<name>.webp. The paintings come on a magenta (#FF00FF) canvas
(design/ui-art-prompts.md): magenta is keyed out, the edge pixels it tinted are
un-mixed, the piece is trimmed to its outline and resized to the size the game
draws it at (times RES in src/ui/assets.ts, so it stays sharp on phones).

Kinds:
  fixed   trimmed and stretched to exactly (w, h) (card frames, dashboard: their layout is the box)
  fit     trimmed, scaled to fit (w, h) keeping its shape, centred on a w x h canvas
  slice   9-slice pieces: trimmed, scaled to height h keeping the shape
  strip   tiling strips (bar fills, top bar): a band of rows cropped, scaled to height h
"""
import os
import sys

import cv2
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'ui')

# Uploaded file (Gemini_Generated_Image_ prefix dropped) -> (name, kind, w, h[, crop box as fractions])
# matched by looking at each image against design/ui-art-prompts.md.
SOURCES = {
    # card frames, cost gem, card back (game size 440 x 632, 120 x 120; x2)
    'k4vf66k4vf66k4vf': ('card_frame_spell', 'fixed', 880, 1264),
    'k4vf66k4vf66k4vf (1)': ('card_frame_ward', 'fixed', 880, 1264),
    'k4vf66k4vf66k4vf (2)': ('card_frame_growth', 'fixed', 880, 1264),
    'k4vf66k4vf66k4vf (3)': ('card_frame_jinx', 'fixed', 880, 1264),
    'k4vf66k4vf66k4vf (4)': ('card_frame_grand', 'fixed', 880, 1264),
    'k4vf66k4vf66k4vf (5)': ('cost_orb', 'fit', 240, 240),
    'k4vf66k4vf66k4vf (6)': ('card_back', 'fixed', 880, 1264),
    # battle screen
    '803oa8803oa8803o': ('dashboard', 'fixed', 1560, 440),
    '803oa8803oa8803o (1)': ('ring_portrait', 'fit', 900, 900),
    '803oa8803oa8803o (2)': ('mana_medallion', 'fit', 720, 720),
    '803oa8803oa8803o (3)': ('btn_end_turn', 'fit', 900, 900),
    '803oa8803oa8803o (4)': ('hp_shield', 'fit', 600, 720),
    '803oa8803oa8803o (5)': ('hp_crest', 'fit', 900, 780),
    '803oa8803oa8803o (6)': ('pile_draw', 'fit', 480, 660),
    '803oa8803oa8803o (7)': ('pile_discard', 'fit', 480, 660),
    '803oa8803oa8803o (8)': ('btn_gear', 'fit', 600, 600),
    '803oa8803oa8803o (9)': ('bar_frame', 'slice', 0, 96),
    'e53w96e53w96e53w': ('bar_cap_left', 'fit', 240, 240),
    'e53w96e53w96e53w (1)': ('bar_fill_hp', 'strip', 512, 48, (0.02, 0.38, 0.98, 0.62)),
    'e53w96e53w96e53w (2)': ('bar_fill_block', 'strip', 512, 48, (0.10, 0.37, 0.90, 0.63)),
    'e53w96e53w96e53w (3)': ('bar_fill_gold', 'strip', 512, 48, (0.0, 0.16, 1.0, 0.82)),
    'e53w96e53w96e53w (4)': ('chip_buff', 'fit', 192, 192),
    'e53w96e53w96e53w (5)': ('chip_debuff', 'fit', 192, 192),
    'e53w96e53w96e53w (6)': ('chip_intent', 'fit', 192, 192),
    # buttons and tabs (9-slice)
    'e53w96e53w96e53w (7)': ('btn_green', 'slice', 0, 160),
    'e53w96e53w96e53w (8)': ('btn_gold', 'slice', 0, 160),
    'e53w96e53w96e53w (9)': ('btn_red', 'slice', 0, 160),
    'v2ir74v2ir74v2ir': ('btn_dark', 'slice', 0, 160),
    'v2ir74v2ir74v2ir (1)': ('btn_disabled', 'slice', 0, 160),
    'v2ir74v2ir74v2ir (2)': ('btn_round', 'fit', 256, 256),
    'v2ir74v2ir74v2ir (3)': ('tab_on', 'slice', 0, 96),
    'v2ir74v2ir74v2ir (4)': ('tab_off', 'slice', 0, 96, (0.0, 0.0, 0.81, 1.0)),
    # panels, ribbons and tiles
    'v2ir74v2ir74v2ir (5)': ('panel_dark', 'slice', 0, 512),
    'v2ir74v2ir74v2ir (6)': ('panel_parchment', 'slice', 0, 512),
    'v2ir74v2ir74v2ir (7)': ('panel_highlight', 'slice', 0, 512),
    'v2ir74v2ir74v2ir (8)': ('panel_choice', 'slice', 0, 192),
    'v2ir74v2ir74v2ir (9)': ('top_bar', 'strip', 0, 96, (0.0, 0.015, 1.0, 0.79)),
    'f0uvvsf0uvvsf0uv': ('title_banner', 'slice', 0, 192),
    'f0uvvsf0uvvsf0uv (1)': ('rune_tile_selected', 'slice', 0, 300),
    'f0uvvsf0uvvsf0uv (2)': ('divider', 'slice', 0, 64),
}


def find(folder: str, stem: str) -> str:
    for ext in ('.jpg', '.png', '.jpeg', '.webp'):
        p = os.path.join(folder, f'Gemini_Generated_Image_{stem}{ext}')
        if os.path.exists(p):
            return p
    raise FileNotFoundError(stem)


def key_magenta(rgb: np.ndarray) -> np.ndarray:
    """RGBA with the magenta canvas transparent. Only pixels near pure magenta are keyed,
    so purple and pink paint inside the piece stays solid."""
    f = rgb.astype(np.float32)
    r, g, b = f[..., 0], f[..., 1], f[..., 2]
    m = np.minimum(r, b) - g  # 255 on pure magenta
    pure = (m > 150).astype(np.uint8)
    near = cv2.dilate(pure, np.ones((9, 9), np.uint8)) > 0
    k = np.clip((m - 40) / 190, 0, 1)  # share of magenta mixed into the pixel
    k = np.where(near, k, 0)
    a = 1 - k
    # un-mix: c = a * paint + k * magenta
    mag = np.array([255, 0, 255], np.float32)
    paint = (f - k[..., None] * mag) / np.maximum(a[..., None], 1e-3)
    paint = np.clip(paint, 0, 255)
    alpha = np.where(a < 0.06, 0, a)
    return np.dstack([paint, alpha * 255]).astype(np.uint8)


def trim(rgba: np.ndarray, level: int = 12) -> np.ndarray:
    ys, xs = np.where(rgba[..., 3] > level)
    return rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def convert(path: str, kind: str, w: int, h: int, box=None) -> Image.Image:
    rgb = np.asarray(Image.open(path).convert('RGB'))
    H, W, _ = rgb.shape
    if box:
        x0, y0, x1, y1 = box
        rgb = rgb[int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)]
    if kind == 'strip':
        im = Image.fromarray(rgb)
        ww = w or round(im.width * h / im.height)
        return im.resize((ww, h), Image.LANCZOS).convert('RGBA')
    rgba = key_magenta(rgb)
    if kind == 'slice':
        # 9-slices are trimmed to their solid outline: faint glow or stray keyed pixels
        # around them would push the label off the art's real centre
        rgba = trim(rgba, 128)
        rgba[..., 3] = np.where(rgba[..., 3] < 128, 0, rgba[..., 3])
    else:
        # fixed pieces too: JPEG noise and faint shadow on the canvas would otherwise
        # stay in the box and push the piece off the centre of its texture
        rgba = trim(rgba, 128)
        rgba[..., 3] = np.where(rgba[..., 3] < 48, 0, rgba[..., 3])
    im = Image.fromarray(rgba, 'RGBA')
    if kind == 'fixed':
        return im.resize((w, h), Image.LANCZOS)
    if kind == 'fit':
        k = min(w / im.width, h / im.height)
        im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        out.paste(im, ((w - im.width) // 2, (h - im.height) // 2))
        return out
    return im.resize((round(im.width * h / im.height), h), Image.LANCZOS)


# Pieces whose right end was cut off in the source sheet (the next tab
# overlaps it): the right half is rebuilt as a mirror of the left half.
MIRROR_LEFT = {'tab_off'}


def mirror_left(im: Image.Image) -> Image.Image:
    half = im.width // 2
    left = im.crop((0, 0, half, im.height))
    out = Image.new('RGBA', (half * 2, im.height))
    out.paste(left, (0, 0))
    out.paste(left.transpose(Image.Transpose.FLIP_LEFT_RIGHT), (half, 0))
    return out


def main() -> None:
    src = sys.argv[1]
    out_dir = sys.argv[2] if len(sys.argv) > 2 else OUT
    only = set(sys.argv[3:])
    os.makedirs(out_dir, exist_ok=True)
    for stem, spec in SOURCES.items():
        name, kind, w, h = spec[:4]
        if only and name not in only:
            continue
        im = convert(find(src, stem), kind, w, h, spec[4] if len(spec) > 4 else None)
        if name in MIRROR_LEFT:
            im = mirror_left(im)
        dst = os.path.join(out_dir, f'{name}.webp')
        im.save(dst, 'WEBP', quality=88, method=6, alpha_quality=90)
        print(f'{name:20s} {im.width}x{im.height} {os.path.getsize(dst) // 1024:4d} KB')


if __name__ == '__main__':
    main()
