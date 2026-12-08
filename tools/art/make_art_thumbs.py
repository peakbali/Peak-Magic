"""Small copies of the spell and starter-card paintings for lists and the hand.

The paintings in src/art/spells and src/art/cards are 768 px wide, which is
what a card close-up needs on a 3x phone screen. Most places show them much
smaller (a Library grid card is about 220 px wide on such a phone, a card in
hand about 300 px), so the game loads these 320 px copies there instead:
a quarter of the memory each and far quicker to decode (src/ui/assets.ts,
artSprite picks the copy by the size the sprite is drawn at).

Run after adding or changing any spell or card painting:
    python3 tools/art/make_art_thumbs.py
Writes src/art/thumbs/<same name>.webp. Pass --recompress to also re-save the
big paintings at QUALITY (done once, 2026-12-08; don't repeat it on the same
files, every re-save loses a little).
"""
import glob
import os
import sys

from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art')
THUMB_W = 320
THUMB_Q = 82
QUALITY = 80

def main() -> None:
    out_dir = os.path.join(ROOT, 'thumbs')
    os.makedirs(out_dir, exist_ok=True)
    recompress = '--recompress' in sys.argv
    n = 0
    for folder in ('spells', 'cards'):
        for f in sorted(glob.glob(os.path.join(ROOT, folder, '*'))):
            if not f.lower().endswith(('.webp', '.png', '.jpg', '.jpeg')):
                continue
            im = Image.open(f).convert('RGB')
            name = os.path.splitext(os.path.basename(f))[0]
            if recompress:
                dst = os.path.join(ROOT, folder, f'{name}.webp')
                im.save(dst, 'WEBP', quality=QUALITY, method=6)
                if dst != f:
                    os.remove(f)
            h = round(im.height * THUMB_W / im.width)
            im.resize((THUMB_W, h), Image.LANCZOS).save(os.path.join(out_dir, f'{name}.webp'), 'WEBP', quality=THUMB_Q, method=6)
            n += 1
    print(f'{n} thumbnails in {out_dir}')

if __name__ == '__main__':
    main()
