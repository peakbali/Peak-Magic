"""App icon from Khen's painted spellbook (2026-12-09): tools/art/src/app_icon_book.png.

Writes the web icons (favicon, PWA, apple-touch) and the Android launcher icons.
Android 8+ adaptive icon: launchers mask the 108dp layer down to about the middle
72dp, so the painting sits at 84/108 of the layer (the mask only trims its outer
rim), on a blurred, enlarged copy of itself that fills the rest. No themed
(monochrome) layer: a one-colour silhouette of a painting would not read.
Usage: python3 tools/art/import_app_icon.py
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SRC = Image.open(ROOT / 'tools/art/src/app_icon_book.png').convert('RGB')
RES = ROOT / 'android/app/src/main/res'
ICONS = ROOT / 'public/icons'
INNER = 84 / 108


def plain(size: int) -> Image.Image:
    return SRC.resize((size, size), Image.LANCZOS)


def padded(size: int) -> Image.Image:
    """The painting in the safe middle, on a blurred copy of itself."""
    big = SRC.resize((size, size), Image.LANCZOS).filter(ImageFilter.GaussianBlur(size / 24))
    inner = round(size * INNER)
    off = (size - inner) // 2
    big.paste(SRC.resize((inner, inner), Image.LANCZOS), (off, off))
    return big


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
save(plain(64), ICONS / 'book-favicon.png')
save(plain(180), ICONS / 'book-apple-touch.png')
save(plain(192), ICONS / 'book-192.png')
save(plain(512), ICONS / 'book-512.png')
save(padded(192), ICONS / 'book-maskable-192.png')
save(padded(512), ICONS / 'book-maskable-512.png')

for dens, k in {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}.items():
    d = RES / f'mipmap-{dens}'
    s, layer = round(48 * k), round(108 * k)
    save(plain(s), d / 'ic_launcher.png')
    save(round_icon(s), d / 'ic_launcher_round.png')
    save(padded(layer), d / 'ic_launcher_background.png')
    save(Image.new('RGBA', (layer, layer), (0, 0, 0, 0)), d / 'ic_launcher_foreground.png')
    (d / 'ic_launcher_monochrome.png').unlink(missing_ok=True)

xml = """<?xml version="1.0" encoding="utf-8"?>
<!-- Layers come from tools/art/import_app_icon.py (the spellbook painting is the background; the foreground is empty). -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
"""
for name in ('ic_launcher', 'ic_launcher_round'):
    (RES / 'mipmap-anydpi-v26' / f'{name}.xml').write_text(xml)
print('app icon written')
