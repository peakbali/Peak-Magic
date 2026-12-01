"""Event paintings and gathering-spot objects from the project uploads.

Usage:  python3 tools/art/import_scene_art.py "<EVENT ART folder>" "<GATHERING SPOT ART folder>"

Events: Gemini painted each scene inside a framed panel with made-up caption
text under it, so only the panel's inside is kept -> src/art/events/event_<id>.webp.
Gathering spots: the object is cut off its plain grey background (same GrabCut
cutout as the materials) -> src/art/gathering/gather_<spot>_act<n>.webp.
Matched by looking at each image against design/event-art-prompts.md.
"""
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
import cutout_materials as cm  # noqa: E402

ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art')
EVENTS = {
    'uf641wuf641wuf64': 'hungry_pudding',
    'uf641wuf641wuf64 (1)': 'frozen_pantry_door',
    'uf641wuf641wuf64 (2)': 'dare_forbidden_wing',
    'uf641wuf641wuf64 (3)': 'whispering_index',
    'uf641wuf641wuf64 (4)': 'letter_from_home',
    'uf641wuf641wuf64 (5)': 'borrowed_crest',
}
# inside of the painted panel on the 2528 x 1696 canvas
PANEL = (76, 90, 2454, 1220)
cm.FLAT_BG.update({'gather_tree_act1', 'gather_tree_act2', 'gather_tree_act3', 'gather_ore_act1'})
SPOTS = {
    'uf641wuf641wuf64 (6)': 'tree_act1',
    'uf641wuf641wuf64 (7)': 'tree_act2',
    'uf641wuf641wuf64 (8)': 'tree_act3',
    'uf641wuf641wuf64 (9)': 'ore_act1',
}


def main() -> None:
    ev_dir, spot_dir = sys.argv[1], sys.argv[2]
    out = os.path.join(ROOT, 'events')
    os.makedirs(out, exist_ok=True)
    for stem, eid in EVENTS.items():
        im = Image.open(cm.find(ev_dir, stem)).convert('RGB').crop(PANEL)
        im = im.resize((1024, round(1024 * im.height / im.width)), Image.LANCZOS)
        dst = os.path.join(out, f'event_{eid}.webp')
        im.save(dst, 'WEBP', quality=84, method=6)
        print(f'event_{eid:22s} {os.path.getsize(dst) // 1024:4d} KB')
    out = os.path.join(ROOT, 'gathering')
    os.makedirs(out, exist_ok=True)
    cm.SIZE = 640
    for stem, sid in SPOTS.items():
        im = cm.cutout(cm.find(spot_dir, stem), f'gather_{sid}')
        dst = os.path.join(out, f'gather_{sid}.webp')
        im.save(dst, 'WEBP', quality=88, method=6, alpha_quality=90)
        print(f'gather_{sid:21s} {os.path.getsize(dst) // 1024:4d} KB')


if __name__ == '__main__':
    main()
