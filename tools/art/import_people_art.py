"""Imports the player portraits and the house crests from the project folder.

Usage: python3 tools/art/import_people_art.py "<PLAYER ART folder>" "<CREST ART folder>"
Needs: pip install numpy pillow opencv-python-headless

Portraits: 512 px square WebP in src/art/players/player_<id>.webp. The game
masks them to a circle (CombatScene, MapScene).
Crests: cut out of their plain grey background with the enemy cutout, padded
to a square, 384 px WebP in src/art/crests/crest_<house>.webp.
"""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
import cutout_enemies  # noqa: E402
from cutout_enemies import cutout  # noqa: E402

# Ravencrest's crest has a soft blue glow outside its gold rim: peel further
cutout_enemies.PEEL_PX_FOR['crest_ravencrest'] = 60
cutout_enemies.PEEL_DARKER['crest_ravencrest'] = 60

ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art')

# Uploaded file (Gemini_Generated_Image_ prefix dropped) -> portrait id, matched
# against design/player-portrait-prompts.md by looking at each face.
PORTRAITS = {
    'kwhef8kwhef8kwhe(2)': 'muggle_1',  # afro puffs, patched robes, pencil
    'kwhef8kwhef8kwhe(3)': 'muggle_2',  # sandy hair, mustard scarf
    'kwhef8kwhef8kwhe': 'muggle_3',  # black bob, patched grey robes
    'kwhef8kwhef8kwhe(4)': 'pure_blood_1',  # long braid, plum robes
    'kwhef8kwhef8kwhe(5)': 'pure_blood_2',  # high-top fade, midnight blue
    'kwhef8kwhef8kwhe(6)': 'pure_blood_3',  # auburn updo, green cape
}
# This one came back already cut to a circle on white: (centre x, centre y, radius) at 2048 px.
CIRCLED = {'pure_blood_2': (1024, 1027, 831)}


def portrait(path: str, pid: str) -> Image.Image:
    im = Image.open(path).convert('RGB')
    if pid in CIRCLED:
        cx, cy, r = CIRCLED[pid]
        a = np.asarray(im).astype(np.int32)
        yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
        outside = np.hypot(xx - cx, yy - cy) > r - 2
        a[outside] = (20, 18, 24)
        im = Image.fromarray(a.astype(np.uint8))
        h = int(r / 0.92)
        im = im.crop((cx - h, cy - h, cx + h, cy + h))
    return im.resize((512, 512), Image.LANCZOS)


def crest(path: str) -> Image.Image:
    out = cutout(path, os.path.basename(path).rsplit('.', 1)[0])
    side = int(max(out.size) * 1.04)
    sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    sq.paste(out, ((side - out.width) // 2, (side - out.height) // 2))
    return sq.resize((384, 384), Image.LANCZOS)


def main() -> None:
    players, crests = sys.argv[1], sys.argv[2]
    for d in ('players', 'crests'):
        os.makedirs(os.path.join(ROOT, d), exist_ok=True)
    for stem, pid in PORTRAITS.items():
        dst = os.path.join(ROOT, 'players', f'player_{pid}.webp')
        portrait(os.path.join(players, f'Gemini_Generated_Image_{stem}.jpg'), pid).save(dst, 'WEBP', quality=88, method=6)
        print('wrote', dst, os.path.getsize(dst) // 1024, 'KB')
    for f in sorted(os.listdir(crests)):
        if not f.startswith('crest_'):
            continue
        dst = os.path.join(ROOT, 'crests', f.rsplit('.', 1)[0] + '.webp')
        crest(os.path.join(crests, f)).save(dst, 'WEBP', quality=90, method=6, alpha_quality=90)
        print('wrote', dst, os.path.getsize(dst) // 1024, 'KB')


if __name__ == '__main__':
    main()
