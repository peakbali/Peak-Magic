"""Imports finished rune and Hearth Spirit art from the project folder.

Usage: python3 tools/art/import_craft_art.py "<RUNE ART folder>" "<HEARTH SPIRIT ART folder>"
Each 2048px square JPG becomes a 384px WebP in src/art/, cut to a soft circle so
the dark tile behind the object doesn't show as a square in the game.
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2] / "src" / "art"
SIZE = 384
# files uploaded without the right name
ALIASES = {"Gemini_Generated_Image_xqyranxqyranxqyr": "rune_ambition"}


def circle_cut(im, inner):
    im = im.convert("RGB").resize((SIZE, SIZE), Image.LANCZOS)
    mask = Image.new("L", (SIZE, SIZE), 0)
    d = ImageDraw.Draw(mask)
    r = SIZE * inner
    c = SIZE / 2
    d.ellipse((c - r, c - r, c + r, c + r), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(SIZE * 0.035))
    out = im.convert("RGBA")
    out.putalpha(mask)
    return out


def main():
    for folder, sub, inner in ((sys.argv[1], "runes", 0.47), (sys.argv[2], "spirits", 0.44)):
        for f in sorted(Path(folder).glob("*.jpg")):
            name = ALIASES.get(f.stem, f.stem)
            dest = ROOT / sub / f"{name}.webp"
            dest.parent.mkdir(parents=True, exist_ok=True)
            circle_cut(Image.open(f), inner).save(dest, "WEBP", quality=86, method=6)
            print("wrote", dest.relative_to(ROOT.parents[1]), dest.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
