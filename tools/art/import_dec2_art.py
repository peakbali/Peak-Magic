"""Potions, the 27 remaining events, Year 2/3 gathering spots and the event and
gathering backgrounds, from Khen's 2026-12-02 uploads.

Usage:  python3 tools/art/import_dec2_art.py /mnt/project-files
Needs:  pip install numpy pillow opencv-python-headless

Every upload was matched by looking at it against design/potion-art-prompts.md
and design/event-art-prompts.md (Gemini file names say nothing about content).

- Potions (flat #808080 background) and gathering spots (flat light grey) are
  cut out with the materials GrabCut cutout -> src/art/potions/potion_<id>.webp,
  src/art/gathering/gather_<spot>_act<n>.webp.
- Events: Gemini framed many scenes (parchment borders, black letterbox bars),
  so each has a hand-set crop box (fractions of the image), measured on a grid
  overlay -> src/art/events/event_<id>.webp, 1024 px wide.
- Backgrounds -> public/art/backgrounds/<name>.webp at 1536 px wide. Two needed
  repairs: the Year 1 kitchen painted its scene twice (a second copy in the
  bottom third), and the Year 3 forest has a blank strip across the top. Both
  are replaced by a fade into the game's dark clear colour.
"""
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
import cutout_materials as cm  # noqa: E402

HERE = os.path.dirname(__file__)
ART = os.path.join(HERE, '..', '..', 'src', 'art')
BG_OUT = os.path.join(HERE, '..', '..', 'public', 'art', 'backgrounds')

# (folder, file stem without Gemini_Generated_Image_) -> potion id
POTIONS = {
    ('potion art', 'mwlm0xmwlm0xmwlm'): 'healing_draught',
    ('potion art', 'mwlm0xmwlm0xmwlm (1)'): 'greater_healing',
    ('potion art', 'mwlm0xmwlm0xmwlm (2)'): 'antidote',
    ('potion art', 'mwlm0xmwlm0xmwlm (3)'): 'soothing_salve',
    ('potion art', 'mwlm0xmwlm0xmwlm (4)'): 'clear_mind',
    ('potion art', 'mwlm0xmwlm0xmwlm (5)'): 'fire_flask',
    ('potion art', 'mwlm0xmwlm0xmwlm (6)'): 'acid_vial',
    ('potion art', 'mwlm0xmwlm0xmwlm (7)'): 'poison_vial',
    ('potion art', 'mwlm0xmwlm0xmwlm (8)'): 'swiftness',
    ('potion art', 'mwlm0xmwlm0xmwlm (9)'): 'iron_skin',
    ('GATHERING SPOT ART', 'bgvr2wbgvr2wbgvr'): 'giants_brew',  # uploaded with the spots
    ('potion art', 'bgvr2wbgvr2wbgvr (1)'): 'clarity',
    ('potion art', 'bgvr2wbgvr2wbgvr (2)'): 'phoenix_tonic',
}

SPOTS = {
    '6al4ys6al4ys6al4 (7)': 'ore_act2',  # Sealing-Wax Furnace
    '6al4ys6al4ys6al4 (8)': 'pond_act2',  # Spilled Inkwell
    '6al4ys6al4ys6al4 (9)': 'bookshelf_act2',  # Restricted Shelf
    '1thuai1thuai1thu': 'ore_act3',  # Glowstone Outcrop
    '1thuai1thuai1thu (1)': 'pond_act3',  # Moonlit Pool
    '1thuai1thuai1thu (2)': 'bookshelf_act3',  # Hermit's Hollow Log
}

FULL = (0, 0, 1, 1)
# stem -> (event id, crop box x0, y0, x1, y1 as fractions)
EVENTS = {
    # Year 1
    'hrgw3fhrgw3fhrgw': ('talking_cookbook', (0, 0.08, 1, 1)),
    'hrgw3fhrgw3fhrgw (1)': ('bubbling_cauldron', (0, 0.015, 1, 0.925)),
    'hrgw3fhrgw3fhrgw (2)': ('herb_garden_tangle', (0, 0, 1, 0.975)),
    'hrgw3fhrgw3fhrgw (3)': ('ghostly_butler', FULL),
    'hrgw3fhrgw3fhrgw (4)': ('runaway_teapot', (0.015, 0.03, 0.985, 0.96)),
    'hrgw3fhrgw3fhrgw (5)': ('prankster_poltergeist', (0, 0.17, 1, 0.82)),
    'hrgw3fhrgw3fhrgw (6)': ('tipped_cabinet', (0, 0.10, 1, 0.83)),
    # every year
    'hrgw3fhrgw3fhrgw (7)': ('lost_homework', (0, 0.18, 1, 0.81)),
    'hrgw3fhrgw3fhrgw (8)': ('gossiping_portrait', FULL),
    'hrgw3fhrgw3fhrgw (9)': ('moving_staircase', FULL),
    'x66ukpx66ukpx66u': ('squeaky_gadget', (0.015, 0.02, 0.982, 0.97)),
    # Year 2
    'hcijf9hcijf9hcij': ('ghostly_tea_party', (0.015, 0.02, 0.985, 0.97)),
    'hcijf9hcijf9hcij (1)': ('ink_flood', (0, 0.06, 1, 0.88)),
    'hcijf9hcijf9hcij (2)': ('headless_hunt', (0.005, 0, 0.99, 0.97)),
    'hcijf9hcijf9hcij (3)': ('library_after_dark', (0.012, 0.025, 0.98, 0.955)),
    'hcijf9hcijf9hcij (4)': ('chained_book', FULL),
    'hcijf9hcijf9hcij (5)': ('riddle_door', FULL),
    'hcijf9hcijf9hcij (6)': ('lost_hedgehog', FULL),
    'hcijf9hcijf9hcij (7)': ('whispering_portrait', (0, 0.10, 1, 0.90)),
    'hcijf9hcijf9hcij (8)': ('mirror_of_wants', (0, 0.10, 1, 1)),
    # Year 3
    '6al4ys6al4ys6al4': ('fairy_ring', FULL),
    '6al4ys6al4ys6al4 (1)': ('troll_bridge', (0, 0, 0.995, 1)),
    '6al4ys6al4ys6al4 (2)': ('will_o_wisp', FULL),
    '6al4ys6al4ys6al4 (3)': ('hermit_hut', (0, 0, 1, 0.965)),
    '6al4ys6al4ys6al4 (4)': ('wounded_stag', (0.02, 0.03, 0.97, 0.955)),
    '6al4ys6al4ys6al4 (5)': ('griffin_statue', (0, 0.11, 1, 0.885)),
    '6al4ys6al4ys6al4 (6)': ('forbidden_vault', (0.01, 0.015, 0.975, 0.965)),
}

BGS = {
    'tnf31vtnf31vtnf3': 'bg_event',
    'tnf31vtnf31vtnf3 (1)': 'bg_gather_act1',
    'tnf31vtnf31vtnf3 (2)': 'bg_gather_act2',
    'tnf31vtnf31vtnf3 (3)': 'bg_gather_act3',
}
DARK = np.array([11, 8, 6], np.float32)  # the game's clear colour 0x0b0806


def smooth(t: np.ndarray) -> np.ndarray:
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def fix_bg(name: str, im: Image.Image) -> Image.Image:
    a = np.asarray(im).astype(np.float32)
    h = a.shape[0]
    y = (np.arange(h) / h)[:, None, None]
    if name == 'bg_gather_act1':
        # keep the first painting (top 65 %), fade it out over the seam
        t = smooth((y - 0.52) / (0.645 - 0.52))
        a = a * (1 - t) + DARK * t
    elif name == 'bg_gather_act3':
        # blank strip above 15.5 %: fade the forest canopy up into the dark
        t = 1 - smooth((y - 0.155) / (0.24 - 0.155))
        a = a * (1 - t) + DARK * t
    return Image.fromarray(a.astype(np.uint8))


def main() -> None:
    root = sys.argv[1]
    done = []

    out = os.path.join(ART, 'potions')
    cm.SIZE = 384
    # glass bottles show the grey through them, so only the outer cut (no hole punching)
    for (folder, stem), pid in POTIONS.items():
        im = cm.cutout(cm.find(os.path.join(root, folder), stem), f'potion_{pid}')
        dst = os.path.join(out, f'potion_{pid}.webp')
        im.save(dst, 'WEBP', quality=88, method=6, alpha_quality=90)
        done.append((dst, im.size))

    out = os.path.join(ART, 'gathering')
    cm.SIZE = 640
    # not the ponds: the inkwell's glass and the pool's moon are the same grey as the background
    cm.FLAT_BG.update(f'gather_{s}' for s in SPOTS.values() if s not in ('pond_act2', 'pond_act3'))
    for stem, sid in SPOTS.items():
        im = cm.cutout(cm.find(os.path.join(root, 'GATHERING SPOT ART'), stem), f'gather_{sid}')
        dst = os.path.join(out, f'gather_{sid}.webp')
        im.save(dst, 'WEBP', quality=88, method=6, alpha_quality=90)
        done.append((dst, im.size))

    out = os.path.join(ART, 'events')
    for stem, (eid, (x0, y0, x1, y1)) in EVENTS.items():
        im = Image.open(cm.find(os.path.join(root, 'event art missing'), stem)).convert('RGB')
        W, H = im.size
        im = im.crop((round(x0 * W), round(y0 * H), round(x1 * W), round(y1 * H)))
        im = im.resize((1024, round(1024 * im.height / im.width)), Image.LANCZOS)
        dst = os.path.join(out, f'event_{eid}.webp')
        im.save(dst, 'WEBP', quality=84, method=6)
        done.append((dst, im.size))

    for stem, name in BGS.items():
        im = Image.open(cm.find(os.path.join(root, 'background event arr'), stem)).convert('RGB')
        im = im.resize((1536, round(im.height * 1536 / im.width)), Image.LANCZOS)
        im = fix_bg(name, im)
        dst = os.path.join(BG_OUT, f'{name}.webp')
        im.save(dst, 'WEBP', quality=82, method=6)
        done.append((dst, im.size))

    for dst, size in done:
        print(f'{os.path.basename(dst):34s} {size[0]}x{size[1]} {os.path.getsize(dst) // 1024:4d} KB')


if __name__ == '__main__':
    main()
