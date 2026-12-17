"""Imports the 5 Jinx card paintings Khen uploaded on 2026-12-16.

Usage: python3 tools/art/import_jinx_art.py "<folder with the uploads>" [out_dir]

Each upload is a 3:2 painting with no text. It is cover-cropped (centred) to the
card's art window (368 x 308, CardView ART), like the spell paintings, and saved
as a 768 px wide WebP in src/art/cards/card_<id>.webp. Run make_art_thumbs.py after.
"""
import glob
import os
import sys

from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'cards')
RATIO = 368 / 308
WIDTH = 768

# upload file name (ends with) -> card id, matched by eye
SOURCES = {
    '1000295250.jpg': '039',  # Homesick: candle, tear-stained letter, flower, wax seal
    '1000295249.jpg': '038',  # Dust Bunny: fluffy grey bunny under a bed
    '1000295248.jpg': '037',  # Ink Blot: ink blot face and tipped inkpot
    '1000295247.jpg': '014',  # Detention Slip: blank slip on a locked door, quill
    '1000295251.jpg': '040',  # Tangled Web: web with a wand and quill caught in it
}


def cover(im: Image.Image) -> Image.Image:
    w, h = im.size
    if w / h > RATIO:
        cw = round(h * RATIO)
        im = im.crop(((w - cw) // 2, 0, (w - cw) // 2 + cw, h))
    else:
        ch = round(w / RATIO)
        im = im.crop((0, (h - ch) // 2, w, (h - ch) // 2 + ch))
    return im.resize((WIDTH, round(WIDTH / RATIO)), Image.LANCZOS)


def main() -> None:
    src = sys.argv[1]
    out_dir = sys.argv[2] if len(sys.argv) > 2 else OUT
    for suffix, cid in SOURCES.items():
        path = glob.glob(os.path.join(src, f'*{suffix}'))[0]
        im = cover(Image.open(path).convert('RGB'))
        dst = os.path.join(out_dir, f'card_{cid}.webp')
        im.save(dst, 'WEBP', quality=80, method=6)
        print(f'card_{cid} {im.width}x{im.height} {os.path.getsize(dst) // 1024} KB')


if __name__ == '__main__':
    main()
