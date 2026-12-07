"""Imports the 18 portraits of the six origins added in PR #67.

Usage: python3 -I tools/art/import_origin_portraits.py "<POTRAIT ART folder>"
Needs: pip install numpy pillow

Each upload is a 2048 px square with the student painted inside a soft round
glow on near-black. We find that glow disk (pixels that differ from the corner
colour), crop a square centred on it so the disk fills the in-game circle mask,
and save 512 px WebP to src/art/players/player_<origin>_<n>.webp, like
import_people_art.py does for Muggle and Pure-blood.
"""
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'players')

# Uploaded file (Gemini_Generated_Image_ prefix dropped) -> portrait id, matched
# by eye against design/origin-portrait-art-prompts.md.
PORTRAITS = {
    'vnf66fvnf66fvnf6': 'stormborn_1',  # Vela Skyhook: wild white-streaked hair, goggles
    'vkpa0fvkpa0fvkpa(1)': 'stormborn_2',  # Oren Bolt: yellow collar, lightning jar
    's1gqfqs1gqfqs1gq(15)': 'stormborn_3',  # Pip Thunderwhistle: puffed cheeks, bell-rope
    's1gqfqs1gqfqs1gq(14)': 'tideborn_1',  # Marisol Reef: dark curls, scallop pauldron
    's1gqfqs1gqfqs1gq(13)': 'tideborn_2',  # Bram Barnacle: cable-knit sweater, rope
    's1gqfqs1gqfqs1gq(12)': 'tideborn_3',  # Nell Shellwright: shell hairpin, barnacle wand
    's1gqfqs1gqfqs1gq(11)': 'emberkin_1',  # Kael Ashforge: sooty face, apron
    's1gqfqs1gqfqs1gq(10)': 'emberkin_2',  # Saffi Cinder: copper braids, smoke from fingers
    's1gqfqs1gqfqs1gq(9)': 'emberkin_3',  # Tamsin Coalbrook: rosy cheeks, miner's lantern
    's1gqfqs1gqfqs1gq': 'gravewatch_1',  # Edda Hollow: black bob, lantern, ghost hands
    's1gqfqs1gqfqs1gq(1)': 'gravewatch_2',  # Silas Morrow: shovel, coin necklace
    's1gqfqs1gqfqs1gq(2)': 'gravewatch_3',  # Wren Lantern: ash-blond, moth on shoulder
    's1gqfqs1gqfqs1gq(3)': 'runewright_1',  # Ivo Chiselhand: chisel behind ear, glowing rune
    's1gqfqs1gqfqs1gq(4)': 'runewright_2',  # Mira Etchwell: pencil bun, tool belt, sketchbook
    's1gqfqs1gqfqs1gq(5)': 'runewright_3',  # Toma Gristle: brass monocle
    's1gqfqs1gqfqs1gq(6)': 'starfallen_1',  # Lyra Quill: curls, glowing freckles, strap
    's1gqfqs1gqfqs1gq(7)': 'starfallen_2',  # Cassius Dimm: pale, spectacles, star chart
    's1gqfqs1gqfqs1gq(8)': 'starfallen_3',  # Nova Pell: silver-streaked hair, crater pendant
}

# How much of the glow disk's width the crop keeps (below 1 trims the soft rim).
FILL = 0.96


def portrait(path: str) -> Image.Image:
    im = Image.open(path).convert('RGB')
    s = 512 / im.width
    a = np.asarray(im.resize((512, 512))).astype(int)
    bg = np.median(np.concatenate([a[:8].reshape(-1, 3), a[-8:].reshape(-1, 3)]), axis=0)
    lit = np.abs(a - bg).sum(2) > 30
    rows = np.where(lit.sum(1) > 8)[0]
    cols = np.where(lit.sum(0) > 8)[0]
    cx = (cols.min() + cols.max()) / 2 / s
    w = (cols.max() - cols.min()) / s
    # the disk is round, so its width gives the size; the bottom often fades out
    cy = (rows.min() / s) + w / 2
    h = w / 2 * FILL
    return im.crop((int(cx - h), int(cy - h), int(cx + h), int(cy + h))).resize((512, 512), Image.LANCZOS)


def main() -> None:
    src = sys.argv[1]
    os.makedirs(ROOT, exist_ok=True)
    for stem, pid in PORTRAITS.items():
        dst = os.path.join(ROOT, f'player_{pid}.webp')
        portrait(os.path.join(src, f'Gemini_Generated_Image_{stem}.jpeg')).save(dst, 'WEBP', quality=88, method=6)
        print('wrote', dst, os.path.getsize(dst) // 1024, 'KB')


if __name__ == '__main__':
    main()
