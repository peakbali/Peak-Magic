"""Cuts the starter card paintings out of the gallery sheet in "STARTER CARD ART/".

Usage: python3 tools/art/import_starter_art.py "<STARTER CARD ART folder>" [out_dir]

The sheet ("Mystical Spellcraft Gallery.png", 1536 x 1024) holds the 7 starter
paintings as portrait panels: 4 on top, 3 below, matched by eye against
design/starter-card-art-prompts.md. Each card shows its painting through the
frame's pointed arch, which covers x 64-289 and y 9-269 of the 368 x 308 art
window (CardView ART). So each panel is scaled to cover the arch (a little
wider) and centred on it, and the hidden rest of the window is filled with a
darkened, blurred stretch of the same panel. Output: src/art/cards/card_<id>.webp
at 768 px wide (6:5).
"""
import os
import sys

from PIL import Image, ImageEnhance, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'cards')
SHEET = 'Mystical Spellcraft Gallery.png'
# card id -> panel box on the sheet (black gutters trimmed)
PANELS = {
    '000': (6, 6, 370, 506),  # Basic Attack: hand, wand, golden spark
    '001': (390, 6, 758, 506),  # Zap: lightning from a wand
    '002': (774, 6, 1146, 506),  # Ward: bubble shield
    '101': (1162, 6, 1530, 506),  # Brave Strike: griffin of fire, Griffindale student
    '201': (8, 522, 510, 1012),  # Peek Beyond: raven on a keyhole with an eye
    '301': (528, 522, 1006, 1012),  # Sett Guard: badger in a glowing sett
    '401': (1024, 522, 1528, 1012),  # Blood Pact: green serpent, hand and wand
}
WIN_W, WIN_H = 368, 308
ARCH = (64, 9, 289, 269)  # visible arch inside the art window
OUT_W = 768


def build(panel: Image.Image) -> Image.Image:
    k = OUT_W / WIN_W
    W, H = OUT_W, round(WIN_H * k)
    # background: the panel stretched over the whole window, blurred and darkened
    bg = panel.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(28))
    bg = ImageEnhance.Brightness(bg).enhance(0.45)
    # the panel covers the arch: 10% wider than it, height following its shape
    ax0, ay0, ax1, ay1 = [v * k for v in ARCH]
    pw = (ax1 - ax0) * 1.1
    ph = pw * panel.height / panel.width
    if ph < (ay1 - ay0) * 1.04:  # wide panels: fit to the arch height instead
        ph = (ay1 - ay0) * 1.04
        pw = ph * panel.width / panel.height
    fg = panel.resize((round(pw), round(ph)), Image.LANCZOS)
    cx = (ax0 + ax1) / 2
    x = round(cx - pw / 2)
    y = round(ay0 - (ph - (ay1 - ay0)) * 0.35)  # crop more off the bottom (behind the title plank)
    # soft edge so the panel melts into the blurred surround
    mask = Image.new('L', fg.size, 255)
    edge = max(8, fg.width // 18)
    inner = Image.new('L', (fg.width - edge * 2, fg.height - edge * 2), 255)
    mask = Image.new('L', fg.size, 0)
    mask.paste(inner, (edge, edge))
    mask = mask.filter(ImageFilter.GaussianBlur(edge / 2))
    bg.paste(fg, (x, y), mask)
    return bg


def main() -> None:
    src = sys.argv[1]
    out_dir = sys.argv[2] if len(sys.argv) > 2 else OUT
    os.makedirs(out_dir, exist_ok=True)
    sheet = Image.open(os.path.join(src, SHEET)).convert('RGB')
    for cid, box in PANELS.items():
        im = build(sheet.crop(box))
        dst = os.path.join(out_dir, f'card_{cid}.webp')
        im.save(dst, 'WEBP', quality=86, method=6)
        print(f'card_{cid} {im.width}x{im.height} {os.path.getsize(dst) // 1024} KB')


if __name__ == '__main__':
    main()
