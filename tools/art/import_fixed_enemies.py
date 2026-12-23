"""Imports Khen's repainted enemies (2026-12-23): the same figures on a hot pink canvas,
so no white from the old grey backgrounds is left in the gaps.

Usage:  python3 tools/art/import_fixed_enemies.py "<fixed background enemies art folder>" [enemy_id ...]
Needs:  pip install numpy pillow opencv-python-headless

Writes public/art/enemies/enemy_<id>.webp, replacing the cut-outs from cutout_enemies.py.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from import_story_art import P, ROOT, cutout  # noqa: E402

SOURCES = {
    'weeping_book_ghost': '2130964bf118c097',
    'grey_lady_of_the_stacks': '28b93264da007338',
    'prankster_poltergeist': '2c79387f00de6522',
    'animated_armor': '349075f76383fbd3',
    'sour_lemon_tart': '57e16292ccb87b83',
    'mossy_grumblestump': '72e73d4cb6415983',
    'thornback_boar': '7f4d7271dde39b5e',
    'moonhowl_wolf': '87341b78d7822216',
    'head_chef_golem': '96956432b44de7f8',
    'thornqueen_spider': 'bd054c29e49c35ea',
    'whisper_moth_swarm': 'c401aa93aac42488',
}

# the magenta eyes would be taken for canvas
SOLID = {'thornqueen_spider': (0.31, 0.325, 0.53, 0.44)}


def main() -> None:
    src, only = sys.argv[1], set(sys.argv[2:])
    for eid, f in SOURCES.items():
        if only and eid not in only:
            continue
        im = cutout(os.path.join(src, f'{P}_{f}.jpeg'), solid=SOLID.get(eid))
        dst = os.path.join(ROOT, 'public', 'art', 'enemies', f'enemy_{eid}.webp')
        im.save(dst, 'WEBP', quality=90, method=6)
        print(f'{eid:26s} {im.width}x{im.height} {os.path.getsize(dst) // 1024:4d} KB', flush=True)


if __name__ == '__main__':
    main()
