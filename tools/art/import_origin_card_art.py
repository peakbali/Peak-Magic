"""Imports the 24 origin card paintings Khen uploaded on 2026-12-21.

Usage: python3 tools/art/import_origin_card_art.py "<ORIGIN CARD folder>" [out_dir]

The uploads are 3:4 portrait paintings, some with a cream paper border. The
painted card frames show only a portrait-shaped arch of the 368 x 308 (6:5) art
area (x 22-78%, y 4-84%), so each painting is fitted to the full height of the
art area, centred, and the side strips (seen only on the evolved frames, whose
window is a wide rectangle) get a blurred, darkened copy of the painting that
fades into it. Saved as a 768 px wide WebP in src/art/cards/card_<id>.webp.
Run make_art_thumbs.py after.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageStat

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'cards')
W, H = 768, 643  # 368:308

PREFIX = 'Gemini_Generated_Image_'
# upload file name -> card id, matched by eye
SOURCES = {
    '8766cc7dfe88938c (1).jpeg': 'or_ancestral_bolt',  # ghostly portraits firing bolts
    '8766cc7dfe88938c (10).jpeg': 'or_hearth_blaze',  # fireplace out of control
    '8766cc7dfe88938c (11).jpeg': 'or_bonfire',  # forest bonfire, dragon plume
    '8766cc7dfe88938c (12).jpeg': 'or_lantern_light',  # blue lantern among headstones
    '8766cc7dfe88938c (13).jpeg': 'or_grave_toll',  # cracked bell, red ripples
    '8766cc7dfe88938c (14).jpeg': 'or_last_rites',  # hooded keeper, spirit over grave
    '8766cc7dfe88938c (15).jpeg': 'or_chisel_strike',  # hammer and chisel on stone
    '8766cc7dfe88938c (16).jpeg': 'or_carved_sigil',  # amber sigil on workbench
    '8766cc7dfe88938c (17).jpeg': 'or_master_glyph',  # glyph tablet like a shield
    '8766cc7dfe88938c (18).jpeg': 'or_falling_star',  # shooting star over castle
    '8766cc7dfe88938c (19).jpeg': 'or_stargaze',  # brass telescope, constellations
    '8766cc7dfe88938c (2).jpeg': 'or_private_tutor',  # floating quill, open book
    '8766cc7dfe88938c (20).jpeg': 'or_comet_trail',  # blue comet, stardust trail
    '8766cc7dfe88938c (3).jpeg': 'or_thunderclap',  # storm clouds over sea cliff
    '8766cc7dfe88938c (4).jpeg': 'or_chain_lightning',  # bolt between brass rods
    '8766cc7dfe88938c (5).jpeg': 'or_storm_charge',  # storm jar and goggles
    '8766cc7dfe88938c (6).jpeg': 'or_riptide',  # curling wave pulling a shell
    '8766cc7dfe88938c (7).jpeg': 'or_coral_shell',  # coral shell in green barrier
    '8766cc7dfe88938c (8).jpeg': 'or_tidal_slam',  # wall of water, shield of foam
    '8766cc7dfe88938c (9).jpeg': 'or_kindle',  # match over twigs
    '8766cc7dfe88938c.jpeg': 'or_heirloom_ward',  # crest shield on velvet cushion
    'f820839c6d3baf11 (1).jpeg': 'or_lucky_penny',  # flipped penny, clover glow
    'f820839c6d3baf11 (2).jpeg': 'or_patch_job',  # robe sleeve patched with tape
    'f820839c6d3baf11.jpeg': 'or_pocket_torch',  # flashlight in stone corridor
}


def is_paper(im: Image.Image, box) -> bool:
    """A strip of the cream paper border (or its thin dark rule): light and low saturation."""
    strip = im.crop(box)
    r, g, b = ImageStat.Stat(strip).mean
    return (r + g + b) / 3 > 150 and max(r, g, b) - min(r, g, b) < 90


def trim_border(im: Image.Image) -> Image.Image:
    """Cuts a cream paper border, plus the dark rule inside it, if the painting has one."""
    w, h = im.size
    if not is_paper(im, (0, 0, w, 4)):
        return im
    # walk in from each side until the strip stops being paper, then past the rule
    def edge(get, limit):
        i = 0
        while i < limit // 6 and is_paper(im, get(i)):
            i += 2
        return i + round(limit * 0.012)
    left = edge(lambda i: (i, h // 4, i + 2, 3 * h // 4), w)
    right = edge(lambda i: (w - i - 2, h // 4, w - i, 3 * h // 4), w)
    top = edge(lambda i: (w // 4, i, 3 * w // 4, i + 2), h)
    bottom = edge(lambda i: (w // 4, h - i - 2, 3 * w // 4, h - i), h)
    return im.crop((left, top, w - right, h - bottom))


def compose(im: Image.Image) -> Image.Image:
    im = trim_border(im)
    # background: the painting cover-scaled, blurred and darkened
    w, h = im.size
    k = max(W / w, H / h)
    bg = im.resize((round(w * k), round(h * k)), Image.BILINEAR)
    bg = bg.crop(((bg.width - W) // 2, (bg.height - H) // 2, (bg.width - W) // 2 + W, (bg.height - H) // 2 + H))
    bg = bg.resize((W // 4, H // 4)).filter(ImageFilter.GaussianBlur(6)).resize((W, H), Image.BILINEAR)
    bg = Image.eval(bg, lambda v: int(v * 0.55))
    # the painting at full height, centred, with its side edges feathered
    fw = round(w * H / h)
    fg = im.resize((fw, H), Image.LANCZOS)
    mask = Image.new('L', (fw, H), 255)
    d = ImageDraw.Draw(mask)
    feather = max(1, fw // 20)
    for x in range(feather):
        a = round(255 * x / feather)
        d.line([(x, 0), (x, H)], fill=a)
        d.line([(fw - 1 - x, 0), (fw - 1 - x, H)], fill=a)
    bg.paste(fg, ((W - fw) // 2, 0), mask)
    return bg


def main() -> None:
    src = sys.argv[1]
    out_dir = sys.argv[2] if len(sys.argv) > 2 else OUT
    for name, cid in SOURCES.items():
        im = compose(Image.open(os.path.join(src, PREFIX + name)).convert('RGB'))
        dst = os.path.join(out_dir, f'card_{cid}.webp')
        im.save(dst, 'WEBP', quality=80, method=6)
        print(f'card_{cid} {im.width}x{im.height} {os.path.getsize(dst) // 1024} KB')


if __name__ == '__main__':
    main()
