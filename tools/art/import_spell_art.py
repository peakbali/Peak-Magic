"""Imports the spell paintings from the project folder.

Usage: python3 tools/art/import_spell_art.py "<SPELL ART folder>" [out_dir]

Gemini pads many of them with a flat dark band (and a few portrait ones with
a frame), so flat rows and columns at the edges are trimmed first. Then each
is cover-cropped to the card's art window (368 x 308, CardView ART) and saved
as a 768 px wide WebP in src/art/spells/spell_<name>.webp.
"""
import os
import sys

import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'spells')
RATIO = 368 / 308
WIDTH = 768

# Uploaded file (Gemini_Generated_Image_ prefix dropped) -> spell art name, matched by
# looking at each image against design/spell-art-prompts.md.
SOURCES = {
    '1y0tu01y0tu01y0t (1)': 'ash_to_dust',
    '1y0tu01y0tu01y0t (2)': 'rain_squall',
    '1y0tu01y0tu01y0t (3)': 'healing_spring',
    '1y0tu01y0tu01y0t (4)': 'undertow',
    '1y0tu01y0tu01y0t (5)': 'mirror_pool',
    '1y0tu01y0tu01y0t (6)': 'ebb_and_flow',
    '1y0tu01y0tu01y0t (7)': 'drown',
    '1y0tu01y0tu01y0t (8)': 'dust_devil',
    '1y0tu01y0tu01y0t (9)': 'crystal_shield',
    '1y0tu01y0tu01y0t': 'ember_clock',
    'a7zmwta7zmwta7zm (1)': 'radiance',
    'a7zmwta7zmwta7zm (2)': 'nightfall',
    'a7zmwta7zmwta7zm (3)': 'clarity',
    'a7zmwta7zmwta7zm (4)': 'time_stop',
    'a7zmwta7zmwta7zm (5)': 'fire_whirl',
    'a7zmwta7zmwta7zm (6)': 'oblivion',
    'a7zmwta7zmwta7zm (7)': 'sunflare',
    'a7zmwta7zmwta7zm (8)': 'black_flame',
    'a7zmwta7zmwta7zm (9)': 'focused_flare',
    'a7zmwta7zmwta7zm': 'gale',
    # 'f4ccv1f4ccv1f4cc': golden sigil in a swirl, matches no prompt; not used
    'sccfiasccfiasccf (1)': 'whisperwind',
    'sccfiasccfiasccf (2)': 'pollen_gust',
    'sccfiasccfiasccf (3)': 'swift_thought',
    'sccfiasccfiasccf (4)': 'tailwind',
    'sccfiasccfiasccf (5)': 'vacuum',
    'sccfiasccfiasccf (6)': 'twilight',
    'sccfiasccfiasccf (7)': 'blessing',
    'sccfiasccfiasccf (8)': 'insight',
    'sccfiasccfiasccf (9)': 'dawn_again',
    'sccfiasccfiasccf': 'dawn_breeze',
    'wul0f2wul0f2wul0 (1)': 'rune_wall',
    'wul0f2wul0f2wul0 (2)': 'fossil_ward',
    'wul0f2wul0f2wul0': 'grave_grasp',
    'y0n6rdy0n6rdy0n6 (1)': 'tidal_wall',
    'y0n6rdy0n6rdy0n6 (2)': 'bedrock',
    'y0n6rdy0n6rdy0n6 (3)': 'bloom',
    'y0n6rdy0n6rdy0n6 (4)': 'steam_burst',
    'y0n6rdy0n6rdy0n6 (5)': 'magma_fist',
    'y0n6rdy0n6rdy0n6 (6)': 'phoenix_spark',
    'y0n6rdy0n6rdy0n6 (7)': 'mud_wall',
    'y0n6rdy0n6rdy0n6 (8)': 'dewfall',
    'y0n6rdy0n6rdy0n6 (9)': 'ironbark',
    'y0n6rdy0n6rdy0n6': 'inferno',
}


def trim_flat(a: np.ndarray, flat: float = 9.0) -> tuple:
    """Box (x0, y0, x1, y1) without the flat bands at the edges."""
    g = a.mean(axis=2)
    rs, cs = g.std(axis=1), g.std(axis=0)
    y0, y1, x0, x1 = 0, g.shape[0], 0, g.shape[1]
    while y1 - y0 > 100 and rs[y1 - 1] < flat:
        y1 -= 1
    while y1 - y0 > 100 and rs[y0] < flat:
        y0 += 1
    while x1 - x0 > 100 and cs[x1 - 1] < flat:
        x1 -= 1
    while x1 - x0 > 100 and cs[x0] < flat:
        x0 += 1
    # a few px more, to lose the soft edge of the band
    m = 6
    return x0 + m, y0 + m, x1 - m, y1 - m


def convert(path: str) -> Image.Image:
    im = Image.open(path).convert('RGB')
    x0, y0, x1, y1 = trim_flat(np.asarray(im).astype(np.float32))
    w, h = x1 - x0, y1 - y0
    if w / h > RATIO:
        nw = int(h * RATIO)
        x0 += (w - nw) // 2
        w = nw
    else:
        nh = int(w / RATIO)
        y0 += int((h - nh) * 0.45)
        h = nh
    return im.crop((x0, y0, x0 + w, y0 + h)).resize((WIDTH, round(WIDTH / RATIO)), Image.LANCZOS)


def main() -> None:
    src = sys.argv[1]
    out_dir = sys.argv[2] if len(sys.argv) > 2 else OUT
    os.makedirs(out_dir, exist_ok=True)
    for stem, name in SOURCES.items():
        out = convert(os.path.join(src, f'Gemini_Generated_Image_{stem}.jpg'))
        dst = os.path.join(out_dir, f'spell_{name}.webp')
        out.save(dst, 'WEBP', quality=84, method=6)
        print(f'{name:18s} {os.path.getsize(dst) // 1024:4d} KB')


if __name__ == '__main__':
    main()
