"""Import Khen's Hollow Door / Corrupted art (project folder "PORTAL ART/").

Usage:  python3 tools/art/import_portal_art.py "<PORTAL ART folder>"

The uploads are unnamed Gemini files; FILES maps each one to what it shows
(checked by eye, 2026-12-14). Outputs go to public/art/backgrounds/ so the
game loads and frees them like the other paintings:

  portal_door_<state>.webp     1400 px square, the Hollow Door (story scenes fill the screen with it)
  portal_door_<state>_s.webp   256 px copy for the title-screen Portal button
  portal_door_eye.webp         the broken Door with the eye open, tall (the Door's breaking story)
  portal_door_shut.webp        the same painting with the eye still shut (the shut eye of door_open laid
                               over it, lined up by hand-checked numbers), so it can open in place
  portal_oneiros.webp          the Oneiroi, wide (story picture)
  portal_oneiros_tall.webp     the Oneiroi, tall (story picture, phone-filling)
  portal_oneiros_sq.webp       the top of the tall one, 1:1 (the Door panel once the Door is broken)
  portal_petals.webp           8 petals cut from both, drawn drifting over them (see oneiros_petals.py)
  portal_oneiros_face.webp     its head, for the round chat portrait
  portal_dawn.webp             Everpeak at dawn (story picture, the ending)
  portal_cleverdore_dream.webp Dreaming Cleverdore (story picture)
  portal_cleverdore_dream_face.webp  his face, for the round chat portrait
  bg_corrupted.webp            Everpeak in the dream, a full-height background
                               (bottom faded to dark like the battle halls)
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from oneiros_petals import lift, strip

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'art', 'backgrounds')
Q = 80

# file name -> what it is
FILES = {
    'Gemini_Generated_Image_z5ogniz5ogniz5og.jpeg': 'door_sealed',     # chained rune wheel, glowing seals
    'Gemini_Generated_Image_z5ogniz5ogniz5og(1).jpeg': 'door_cracked',  # purple lightning cracks across the wheel
    'Gemini_Generated_Image_z5ogniz5ogniz5og(2).jpeg': 'door_nearly',   # split down the middle, the vortex showing
    'Gemini_Generated_Image_z5ogniz5ogniz5og(3).jpeg': 'door_open',     # wheel broken away, the vortex open
    'Gemini_Generated_Image_7hp34v7hp34v7hp3(1).jpeg': 'bg_corrupted',  # tall: Everpeak courtyard in the nightmare
    'Gemini_Generated_Image_7hp34v7hp34v7hp3(2).jpeg': 'cleverdore_dream',
    'portal_door_eye.jpg': 'eye',                                       # tall: the broken Door, the eye awake (Khen 2026-12-26)
    # The Oneiroi (Khen 2026-12-14), replacing the first starry-sleeper stand-in:
    # a faceless winged dream god in a poppy field among ruins
    'Gemini_Generated_Image_40ubqs40ubqs40ub.jpeg': 'oneiros',          # wide
    'Gemini_Generated_Image_s7jvjes7jvjes7jv.jpeg': 'oneiros_tall',     # tall, also gives the round face
    'Gemini_Generated_Image_7hp34v7hp34v7hp3(4).jpeg': 'dawn',          # wide: Everpeak at sunrise
}

FADE_FROM, FADE_TO = 0.72, 0.8
FADE_COLOR = np.array([11, 8, 6], np.float32)


def save(im: Image.Image, name: str) -> None:
    path = os.path.join(OUT, f'{name}.webp')
    im.save(path, 'WEBP', quality=Q, method=6)
    print(f'{name}: {im.size[0]}x{im.size[1]} {os.path.getsize(path) // 1024} KB')


def fit(im: Image.Image, w: int) -> Image.Image:
    return im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)


def shut_eye(eye: Image.Image, src: str) -> Image.Image:
    """The open-eye Door with door_open's shut eye blended in (soft oval round the socket)."""
    name = next(f for f, what in FILES.items() if what == 'door_open')
    old = Image.open(os.path.join(src, name)).convert('RGB')
    # door_open -> eye painting: x' = 1.497 x - 776.5, y' = 1.4428 y - 129.5 (feature matching)
    sx, sy, dx, dy = 1.49705, 1.44278, -776.5, -129.5
    old = old.transform(eye.size, Image.AFFINE, (1 / sx, 0, -dx / sx, 0, 1 / sy, -dy / sy), Image.BICUBIC)
    mask = Image.new('L', eye.size, 0)
    ImageDraw.Draw(mask).ellipse((470, 1070, 1200, 1610), fill=255)
    return Image.composite(old, eye, mask.filter(ImageFilter.GaussianBlur(45)))


def main(src: str) -> None:
    os.makedirs(OUT, exist_ok=True)
    petals: list[np.ndarray] = []
    for f, what in FILES.items():
        path = os.path.join(src, f)
        if not os.path.exists(path):
            print('missing', f)
            continue
        im = Image.open(path).convert('RGB')
        if what.startswith('door_'):
            save(im.resize((1400, 1400), Image.LANCZOS), f'portal_{what}')
            save(im.resize((256, 256), Image.LANCZOS), f'portal_{what}_s')
        elif what == 'bg_corrupted':
            im = fit(im, 1536)
            a = np.asarray(im).astype(np.float32)
            h = a.shape[0]
            y = np.arange(h, dtype=np.float32) / h
            k = np.clip((y - FADE_FROM) / (FADE_TO - FADE_FROM), 0, 1)[:, None, None] * 0.92
            a = a * (1 - k) + FADE_COLOR * k
            save(Image.fromarray(a.clip(0, 255).astype(np.uint8)), 'bg_corrupted')
        elif what == 'cleverdore_dream':
            save(im.resize((1400, 1400), Image.LANCZOS), 'portal_cleverdore_dream')
            s = im.width
            cx, cy, half = 0.47 * s, 0.25 * s, 0.15 * s
            face = im.crop((int(cx - half), int(cy - half), int(cx + half), int(cy + half)))
            save(face.resize((256, 256), Image.LANCZOS), 'portal_cleverdore_dream_face')
        elif what == 'eye':
            save(fit(im, 1440), 'portal_door_eye')
            save(fit(shut_eye(im, src), 1440), 'portal_door_shut')
        elif what == 'oneiros_tall':
            clean, cuts = lift(im, what)
            petals += cuts
            save(fit(clean, 1400), 'portal_oneiros_tall')
            save(im.crop((0, 0, im.width, im.width)).resize((1080, 1080), Image.LANCZOS), 'portal_oneiros_sq')
            cx, cy, half = 0.415 * im.width, 0.185 * im.height, 0.13 * im.width
            face = im.crop((int(cx - half), int(cy - half), int(cx + half), int(cy + half)))
            save(face.resize((256, 256), Image.LANCZOS), 'portal_oneiros_face')
        elif what == 'oneiros':
            clean, cuts = lift(im, what)
            petals += cuts
            save(fit(clean, 2400), 'portal_oneiros')
        else:
            save(fit(im, 2400), f'portal_{what}')

    save(strip(sorted(petals, key=lambda c: -c.size)), 'portal_petals')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '/mnt/project-files/PORTAL ART')
