"""Cut the AI wand paintings out of their glowing tiles into src/art/wands/wand_<id>.webp.

Usage:  python3 tools/art/import_wands.py "<WAND ART folder>" [out_dir]

The WAND ART folder holds one 4 x 4 sheet of 16 wands (svavyb...) and two
single wands. The sheet's order doesn't follow wand-art-prompts-v6.md, so each
cell was matched by eye; willow (0, 0) and holly (0, 2) use their better
single images instead. Same cutout as tools/art/cutout_materials.py.
"""
import os
import sys
import tempfile

from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
import cutout_materials as cm  # noqa: E402

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'wands')
SHEET = 'svavybsvavybsvav'
# grid lines of the 2816 x 1536 sheet, in pixels
XS = [41, 722, 1410, 2097, 2773]
YS = [41, 400, 763, 1129, 1476]
CELLS = {
    # Khen (2026-12-01): the sheet holds all 16 wands. Matched by eye; it was not
    # painted from wand-art-prompts-v6.md, so a few are the closest fit.
    (0, 1): 'sunwood',    # golden glow all along it
    (0, 3): 'glass',      # pale, luminous, icicle-straight
    (1, 0): 'birch',      # white papery bark, sparkles
    (1, 1): 'maple',      # red-orange, maple leaf on the handle
    (1, 2): 'hazel',      # honey-brown with a twist
    (1, 3): 'oak',        # dark gnarled, sturdy wood
    (2, 0): 'ash',        # smooth, straight, banded
    (2, 1): 'pine',       # rough, pinecone at the handle, green tip
    (2, 2): 'driftwood',  # twisted sea-worn wood, sea-spray glow
    (2, 3): 'rowan',      # thorny branch with red berries
    (3, 0): 'cherry',     # pink, blossoms and petals
    (3, 1): 'vine',       # living green vine
    (3, 2): 'elm',        # grey-brown worn grip, blue-grey haze
    (3, 3): 'ebony',      # glossy black
}
SINGLES = {'9p53su9p53su9p53': 'willow', 'x5qm37x5qm37x5qm': 'holly'}
INSET = 12
# red glow disc behind the holly wand (OpenCV hue)
cm.PEEL_HUE.update({'wand_holly': 175})
cm.PEEL_SAT.update({'wand_holly': 60})
# golden glow along the sunwood wand, pale light streaks beside the ash wand
cm.PEEL_HUE.update({'wand_sunwood': 25})
cm.PEEL_SAT.update({'wand_sunwood': 70})
cm.PEEL_WHITE.add('wand_ash')
cm.PEEL_HUE.update({'wand_ash': 100})


def main() -> None:
    src = sys.argv[1]
    out_dir = sys.argv[2] if len(sys.argv) > 2 else OUT
    os.makedirs(out_dir, exist_ok=True)
    jobs = [(cm.find(src, stem), wid) for stem, wid in SINGLES.items()]
    sheet = Image.open(cm.find(src, SHEET)).convert('RGB')
    tmp = tempfile.mkdtemp()
    for (r, c), wid in CELLS.items():
        box = (XS[c] + INSET, YS[r] + INSET, XS[c + 1] - INSET, YS[r + 1] - INSET)
        p = os.path.join(tmp, f'{wid}.png')
        sheet.crop(box).save(p)
        jobs.append((p, wid))
    only = set(sys.argv[3:])
    for path, wid in jobs:
        if only and wid not in only:
            continue
        out = cm.cutout(path, f'wand_{wid}')
        dst = os.path.join(out_dir, f'wand_{wid}.webp')
        out.save(dst, 'WEBP', quality=90, method=6, alpha_quality=90)
        print(f'{wid:10s} {os.path.getsize(dst) // 1024:4d} KB')


if __name__ == '__main__':
    main()
