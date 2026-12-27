"""App icon from Khen's fire wizard painting (2026-12-27): tools/art/src/app_icon_fire_wizard.png.

Writes the web icons (favicon, PWA, apple-touch) and the Android launcher icons.
Android 8+ adaptive icon: launchers mask the 108dp layer down to about the middle
72dp, so the painting sits at 76/108 of the layer, which keeps the wizard, card and
rune inside the mask. Around it the painting's own dark edge is stretched outward,
with a soft join. No themed (monochrome) layer: a one-colour silhouette of a
painting would not read.
Usage: python3 tools/art/import_app_icon.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SRC = Image.open(ROOT / 'tools/art/src/app_icon_fire_wizard.png').convert('RGB')
RES = ROOT / 'android/app/src/main/res'
ICONS = ROOT / 'public/icons'
INNER = 76 / 108


def plain(size: int) -> Image.Image:
    return SRC.resize((size, size), Image.LANCZOS)


def padded(size: int) -> Image.Image:
    """The painting in the safe middle, its edge colours stretched out to the rim."""
    inner = round(size * INNER)
    off = (size - inner) // 2
    art = SRC.resize((inner, inner), Image.LANCZOS)
    end = off + inner
    rest = size - end
    out = Image.new('RGB', (size, size))
    out.paste(art, (off, off))
    # stretch the left and right edges, then the full-width top and bottom rows
    out.paste(out.crop((off, 0, off + 1, size)).resize((off, size)), (0, 0))
    out.paste(out.crop((end - 1, 0, end, size)).resize((rest, size)), (end, 0))
    out.paste(out.crop((0, off, size, off + 1)).resize((size, off)), (0, 0))
    out.paste(out.crop((0, end - 1, size, end)).resize((size, rest)), (0, end))
    out = out.filter(ImageFilter.GaussianBlur(size / 40))
    # feathered join, so no square outline shows
    f = max(1, round(inner * 0.03))
    mask = Image.new('L', (inner, inner), 0)
    ImageDraw.Draw(mask).rectangle((f, f, inner - f - 1, inner - f - 1), fill=255)
    out.paste(art, (off, off), mask.filter(ImageFilter.GaussianBlur(f / 2)))
    return out


def round_icon(size: int) -> Image.Image:
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    mask = Image.new('L', (size * 4, size * 4), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
    out.paste(plain(size), (0, 0), mask.resize((size, size), Image.LANCZOS))
    return out


def save(img: Image.Image, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, optimize=True)


# Web icons carry the art's name: a new file name is the only thing that makes
# installed web apps and browser icon caches fetch a new icon. If the icon art
# changes again, give these files a new name (and update index.html and
# public/manifest.webmanifest to match).
save(plain(64), ICONS / 'fire-wizard-favicon.png')
save(plain(180), ICONS / 'fire-wizard-apple-touch.png')
save(plain(192), ICONS / 'fire-wizard-192.png')
save(plain(512), ICONS / 'fire-wizard-512.png')
save(padded(192), ICONS / 'fire-wizard-maskable-192.png')
save(padded(512), ICONS / 'fire-wizard-maskable-512.png')

for dens, k in {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}.items():
    d = RES / f'mipmap-{dens}'
    s, layer = round(48 * k), round(108 * k)
    save(plain(s), d / 'ic_launcher.png')
    save(round_icon(s), d / 'ic_launcher_round.png')
    save(padded(layer), d / 'ic_launcher_background.png')
    save(Image.new('RGBA', (layer, layer), (0, 0, 0, 0)), d / 'ic_launcher_foreground.png')
    (d / 'ic_launcher_monochrome.png').unlink(missing_ok=True)

xml = """<?xml version="1.0" encoding="utf-8"?>
<!-- Layers come from tools/art/import_app_icon.py (the fire wizard painting is the background; the foreground is empty). -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
"""
for name in ('ic_launcher', 'ic_launcher_round'):
    (RES / 'mipmap-anydpi-v26' / f'{name}.xml').write_text(xml)
print('app icon written')
