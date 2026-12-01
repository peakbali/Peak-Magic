"""Map node icons and the two-spot gathering sheet from the project uploads.

Usage:  python3 tools/art/import_map_art.py "<NODE ART folder>" "<GATHERING SPOT ART folder>"

Node icons: one 5 x 2 sheet of round brass-rimmed badges on grey, cut as circles
-> src/art/map/map_<kind>.webp (256 px), which mapIcon (src/ui/run/mapIcons.ts) draws
instead of the ink stamp. Gathering: one sheet with the pond (left) and bookshelf
(right) in framed panels; each panel is cropped square and cut off its grey
background like the other spots -> src/art/gathering/gather_<spot>_act1.webp.
"""
import os
import sys
import tempfile

import cv2
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(__file__))
import cutout_materials as cm  # noqa: E402

ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art')
NODE_SHEET = 'i50rnui50rnui50r'
# badge centres on a 1400-wide preview of the sheet, radius 98
NODES = [
    ((192, 128), 'fight'), ((446, 128), 'elite'), ((698, 128), 'boss'), ((950, 128), 'event'), ((1205, 128), 'shop'),
    ((192, 372), 'rest'), ((446, 372), 'gather_tree'), ((698, 372), 'gather_ore'), ((950, 372), 'gather_pond'),
    ((1205, 372), 'gather_bookshelf'),
]
R = 98
SPOT_SHEET = 'djmvd5djmvd5djmv'
# square crops of the two panels on the 2048 canvas (labels left out)
SPOTS = {'pond_act1': (70, 150, 990, 1070), 'bookshelf_act1': (1068, 150, 1988, 1070)}


def badge(im: Image.Image, cx: float, cy: float, r: float) -> Image.Image:
    # find the rim's true centre: the circle of dark-brown rim pixels around the guess
    box = (int(cx - r), int(cy - r), int(cx + r), int(cy + r))
    crop = im.crop(box).convert('RGBA')
    n = crop.width
    big = 4
    mask = Image.new('L', (n * big, n * big), 0)
    e = max(3, n // 40)  # just inside the rim, clear of the sheet's grey drop shadow
    ImageDraw.Draw(mask).ellipse((e * big, e * big, (n - e) * big, (n - e) * big), fill=255)
    mask = mask.resize((n, n), Image.LANCZOS)
    crop.putalpha(mask)
    return crop.resize((256, 256), Image.LANCZOS)


def flat_cutout(rgb: np.ndarray, size: int) -> Image.Image:
    """Cut an object off a flat light-grey canvas by colour distance (GrabCut loses grey stone)."""
    full = rgb.astype(np.int16)
    bg = np.median(full[:20, :20].reshape(-1, 3), 0)
    dist = np.abs(full - bg).max(2)
    lum = full.mean(2).astype(np.float32)
    sat = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)[..., 1]
    sm = cv2.GaussianBlur(lum, (0, 0), 1.5)
    grad = cv2.GaussianBlur(np.hypot(cv2.Sobel(sm, cv2.CV_32F, 1, 0), cv2.Sobel(sm, cv2.CV_32F, 0, 1)), (0, 0), 3)
    glow = (grad < 10) & (lum > 120) & (sat > 25)  # the soft coloured aura around it
    fg = ((dist > 30) & ~glow).astype(np.uint8)
    fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
    fg = (lab == 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))).astype(np.uint8)
    cnts, _ = cv2.findContours(fg, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    filled = np.zeros_like(fg)
    cv2.drawContours(filled, cnts, -1, 1, thickness=cv2.FILLED)
    a = cv2.GaussianBlur(filled.astype(np.float32), (0, 0), 1.2)
    alpha = np.clip((a - 0.5) * 2.2 + 0.5, 0, 1)
    ys, xs = np.where(alpha > 0.04)
    rgba = np.dstack([rgb, (alpha * 255).astype(np.uint8)])[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    side = int(max(rgba.shape[:2]) * 1.06)
    sq = np.zeros((side, side, 4), np.uint8)
    oy, ox = (side - rgba.shape[0]) // 2, (side - rgba.shape[1]) // 2
    sq[oy:oy + rgba.shape[0], ox:ox + rgba.shape[1]] = rgba
    return Image.fromarray(sq, 'RGBA').resize((size, size), Image.LANCZOS)


def main() -> None:
    node_dir, spot_dir = sys.argv[1], sys.argv[2]
    im = Image.open(cm.find(node_dir, NODE_SHEET)).convert('RGB')
    f = im.width / 1400
    # tighten each guess onto the badge: centre of the non-grey pixels nearby
    a = np.asarray(im).astype(int)
    out = os.path.join(ROOT, 'map')
    os.makedirs(out, exist_ok=True)
    for (x, y), kind in NODES:
        cx, cy, r = x * f, y * f, R * f
        win = a[int(cy - r * 1.15):int(cy + r * 1.15), int(cx - r * 1.15):int(cx + r * 1.15)]
        fg = (win.max(2) - win.min(2) > 22) | (win.mean(2) < 120)
        ys, xs = np.where(fg)
        # the row through the guessed centre has no label text: its fg extent is the badge width
        mid = fg[fg.shape[0] // 2]
        xs = np.where(mid)[0]
        cx += (xs.min() + xs.max()) / 2 - win.shape[1] / 2
        r = (xs.max() - xs.min()) / 2
        dst = os.path.join(out, f'map_{kind}.webp')
        badge(im, cx, cy, r).save(dst, 'WEBP', quality=88, alpha_quality=90)
        print(dst)
    sheet = Image.open(cm.find(spot_dir, SPOT_SHEET)).convert('RGB')
    out = os.path.join(ROOT, 'gathering')
    cm.SIZE = 640
    with tempfile.TemporaryDirectory() as tmp:
        for sid, box in SPOTS.items():
            p = os.path.join(tmp, f'{sid}.jpg')
            sheet.crop(box).save(p, quality=95)
            # the grey stone sink is as grey as the canvas, which GrabCut gets wrong
            cut = flat_cutout(np.asarray(sheet.crop(box)), 640) if sid == 'pond_act1' else cm.cutout(p, f'gather_{sid}')
            dst = os.path.join(out, f'gather_{sid}.webp')
            cut.save(dst, 'WEBP', quality=88, method=6, alpha_quality=90)
            print(dst)


if __name__ == '__main__':
    main()
