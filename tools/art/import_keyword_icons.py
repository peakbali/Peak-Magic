"""Turn Khen's keyword emblems into game icons that match the painted status tiles.

Usage:  python3 tools/art/import_keyword_icons.py "<Keyword Icon ART dir>" [out_dir]

Each upload is one emblem on a plain white background. The white is cut away
(flooded in from the border, with soft colour-to-alpha on the light glow so it
blends), the emblem is trimmed and set on a painted rounded-square tile in the
keyword's family colour (design/status-keyword-icon-prompts.md):
  card rule   -> slate tile, silver-steel rim
  house       -> slate tile, house-colour rim
  bad card    -> bruised purple tile, crimson-purple rim
Saved as src/art/ui/icon_<keyword>.webp, which replaces the emoji SVG.
"""
import os
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'ui')
SIZE = 128
WORK = 512  # tile is built at this size, then scaled down

STEEL = (150, 165, 185)
SLATE = ((52, 62, 78), (28, 33, 44))       # top, bottom of the tile fill
PURPLE = ((66, 40, 78), (34, 18, 42))
RIM = {
    'rule': STEEL,
    'ravencrest': (60, 110, 210),
    'slytherwyn': (40, 150, 90),
    'griffindale': (190, 45, 45),
    'huffleball': (220, 170, 50),
    'bad': (150, 50, 100),
    # statuses (design/status-icon-prompts-batch2.md): a rim close to the painting's own colour
    'mist': (120, 165, 205),
    'veil': (140, 130, 195),
    'gold': (190, 145, 60),
    'ember': (185, 80, 45),
    'wind': (90, 160, 160),
}

# keyword -> (source file, family). Names follow Khen's file names; the unnamed
# wand-and-star file (the First Cast prompt) went to Ready, since Khen named the bow First Cast.
SOURCES = {
    'channel': ('channel.jpg', 'rule'),
    'echo': ('echo.jpg', 'rule'),
    'first_cast': ('first cast.jpg', 'rule'),
    'fleeting': ('fleeting.jpg', 'rule'),
    'foresight': ('foresight.jpg', 'ravencrest'),
    'jinx': ('jinx.jpg', 'bad'),
    'rebound': ('rebound.jpg', 'rule'),
    'ritual': ('ritual.jpg', 'slytherwyn'),
    'vanish': ('vanish.jpg', 'rule'),
    'ready': ('Gemini_Generated_Image_uohmuduohmuduohm (3).jpg', 'rule'),
    # second batch: painted on their own dark background, which becomes the tile's face
    'together': ('Gemini_Generated_Image_9hr97y9hr97y9hr9 (1).jpg', 'huffleball'),
    'brave': ('Gemini_Generated_Image_9hr97y9hr97y9hr9 (2).jpg', 'griffindale'),
    'overflow': ('Gemini_Generated_Image_9hr97y9hr97y9hr9 (3).jpg', 'ravencrest'),
    'unstable': ('Gemini_Generated_Image_9hr97y9hr97y9hr9.jpg', 'bad'),
    # statuses that used to borrow another icon
    'intangible': ('Gemini_Generated_Image_35935d1041c6dc1c.jpeg', 'mist'),
    'ethereal': ('Gemini_Generated_Image_35935d1041c6dc1c(1).jpeg', 'veil'),
    'guardian': ('Gemini_Generated_Image_35935d1041c6dc1c(2).jpeg', 'gold'),
    'fury_next': ('Gemini_Generated_Image_35935d1041c6dc1c(3).jpeg', 'ember'),
    'discount_next': ('Gemini_Generated_Image_35935d1041c6dc1c(4).jpeg', 'wind'),
}
# painted on a dark background -> how much of the picture to keep (trims the empty edge)
DARK_BG = {
    'together': 0.86, 'brave': 0.86, 'overflow': 0.86, 'unstable': 0.86,
    'intangible': 0.76, 'ethereal': 0.76, 'guardian': 0.76, 'fury_next': 0.76, 'discount_next': 0.76,
}


def cutout(path: str) -> Image.Image:
    """Emblem on white -> RGBA emblem, trimmed."""
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    lo = a.min(2)
    light = (lo > 200).astype(np.uint8)
    # light pixels reachable from the border are background or outer glow
    n, lab = cv2.connectedComponents(light, connectivity=4)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    outside = np.isin(lab, list(edge))
    # big pure-white pockets shut in by the emblem (inside the bow string) are background too
    white = (lo > 238).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(white, connectivity=4)
    for k in range(1, n):
        if st[k, cv2.CC_STAT_AREA] > lo.size * 0.002:
            outside |= lab == k
    # colour-to-alpha against white: the least alpha that explains the pixel over white
    c2a = ((255 - lo) / 255).clip(0, 1)
    c2a = np.clip(c2a * 1.6, 0, 1)  # keep faint glow visible on the dark tile
    alpha = np.where(outside, c2a, 1.0)
    alpha = cv2.GaussianBlur(alpha, (3, 3), 0)
    # un-blend the white so light glow does not stay milky
    safe = np.maximum(alpha, 1e-3)[..., None]
    rgb = np.where(outside[..., None], ((a - 255 * (1 - safe)) / safe).clip(0, 255), a)
    keep = alpha > 0.06
    ys, xs = np.where(keep)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    rgba = np.dstack([rgb, alpha * 255]).astype(np.uint8)[y0:y1, x0:x1]
    return Image.fromarray(rgba, 'RGBA')


def tile(family: str) -> Image.Image:
    top, bot = PURPLE if family == 'bad' else SLATE
    rim = RIM[family]
    s = WORK
    r = s // 7
    im = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    # outline, rim, then the gradient fill inset
    mask = Image.new('L', (s, s), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, s - 1, s - 1), r, fill=255)
    im.paste((10, 8, 8, 255), (0, 0), mask)
    b = s // 64
    rim_im = Image.new('RGBA', (s, s))
    g = np.linspace(1.25, 0.7, s)[:, None, None]
    rim_im = Image.fromarray(np.clip(np.ones((s, s, 3)) * np.array(rim) * g, 0, 255).astype(np.uint8)).convert('RGBA')
    m2 = Image.new('L', (s, s), 0)
    ImageDraw.Draw(m2).rounded_rectangle((b, b, s - 1 - b, s - 1 - b), r - b, fill=255)
    im.paste(rim_im, (0, 0), m2)
    inset = b + s // 26
    m3 = Image.new('L', (s, s), 0)
    ImageDraw.Draw(m3).rounded_rectangle((inset, inset, s - 1 - inset, s - 1 - inset), r - inset // 2, fill=255)
    m3o = Image.new('L', (s, s), 0)
    ImageDraw.Draw(m3o).rounded_rectangle((inset - b, inset - b, s - 1 - inset + b, s - 1 - inset + b), r - inset // 2 + b, fill=255)
    im.paste((10, 8, 8, 255), (0, 0), m3o)
    t = np.linspace(0, 1, s)[:, None, None]
    fill = (np.array(top) * (1 - t) + np.array(bot) * t) * np.ones((s, s, 3))
    # soft light from the upper left
    yy, xx = np.mgrid[0:s, 0:s] / s
    glow = np.exp(-(((xx - 0.38) ** 2 + (yy - 0.36) ** 2) / 0.12))[..., None]
    fill = np.clip(fill + glow * 40, 0, 255).astype(np.uint8)
    im.paste(Image.fromarray(fill).convert('RGBA'), (0, 0), m3)
    return im


def on_face(path: str, family: str, keep: float) -> Image.Image:
    """Emblem painted on a dark background: crop to the emblem and use the painting as the tile face."""
    t = tile(family)
    src = Image.open(path).convert('RGB')
    w, h = src.size
    c = int(min(w, h) * keep)  # trim the empty vignette edge so the emblem fills the tile
    src = src.crop(((w - c) // 2, (h - c) // 2, (w + c) // 2, (h + c) // 2))
    s = WORK
    inset = s // 64 + s // 26
    r = s // 7
    face = src.resize((s - 2 * inset, s - 2 * inset), Image.LANCZOS).convert('RGBA')
    m = Image.new('L', face.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, face.width - 1, face.height - 1), r - inset // 2, fill=255)
    t.paste(face, (inset, inset), m)
    return t.resize((SIZE, SIZE), Image.LANCZOS)


def compose(emblem: Image.Image, family: str) -> Image.Image:
    t = tile(family)
    box = int(WORK * 0.78)
    e = emblem.copy()
    e.thumbnail((box, box), Image.LANCZOS)
    # dark halo so the emblem reads on the tile at 24 px
    halo = Image.new('RGBA', e.size, (0, 0, 0, 0))
    halo.putalpha(e.getchannel('A').point(lambda v: min(255, v * 2)).filter(ImageFilter.GaussianBlur(6)).point(lambda v: v * 0.55))
    x, y = (WORK - e.width) // 2, (WORK - e.height) // 2
    t.alpha_composite(halo, (x, y + 4))
    t.alpha_composite(e, (x, y))
    return t.resize((SIZE, SIZE), Image.LANCZOS)


def main() -> None:
    src = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else OUT
    os.makedirs(out, exist_ok=True)
    for key, (fname, family) in SOURCES.items():
        path = os.path.join(src, fname)
        im = on_face(path, family, DARK_BG[key]) if key in DARK_BG else compose(cutout(path), family)
        p = os.path.join(out, f'icon_{key}.webp')
        im.save(p, 'WEBP', quality=90)
        print(p)


if __name__ == '__main__':
    main()
