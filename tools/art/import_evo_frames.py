"""Cut Khen's evolved-spell card frames (project folder "UI ART/") into game textures.

Usage:  python3 tools/art/import_evo_frames.py "<UI ART folder>" [out_dir]

The three frames (silver step II, crimson-and-gold Power, sapphire-and-silver
Flow) are painted on plain white with a white art window and a white text box.
The white around the card and inside the art window is cut away (soft
colour-to-alpha on the window's inner glow, so the glow tints the painting
under it); the text box stays as painted.

The card body (the rows that span the full card width) is stretched to
880 x 1264 like the other card frames (CardView draws them at 440 x 632). Any
ornament that pokes above the body (the silver gem, the Power arch) is kept
in extra rows on top; their height is printed and goes in EVO_TOP in
src/ui/CardView.ts. Run it, then read the measured layout it prints
(title plank, art window, text box) into the FRAME table there.
"""
import os
import sys

import cv2
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'ui')
W, H = 880, 1264

# matched by eye: plain silver = step II, crimson and gold = Power (III/IV a),
# sapphire and silver = Flow (III/IV b)
SOURCES = {
    'Gemini_Generated_Image_8va7wk8va7wk8va7.jpg': 'card_frame_evo2',
    'Gemini_Generated_Image_8va7wk8va7wk8va7 (1).jpg': 'card_frame_power',
    'Gemini_Generated_Image_8va7wk8va7wk8va7 (2).jpg': 'card_frame_flow',
}


def flood(mask: np.ndarray, seeds) -> np.ndarray:
    """The parts of `mask` connected to any seed point (x, y)."""
    n, lab = cv2.connectedComponents(mask.astype(np.uint8), connectivity=4)
    keep = {lab[y, x] for x, y in seeds} - {0}
    return np.isin(lab, list(keep))


def cut(path: str):
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    h, w, _ = a.shape
    lo = a.min(2)
    mean = a.mean(2)

    # 1. the white page around the card: light pixels reachable from the border
    border = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]
    outside = flood(lo > 225, border)
    card = ~outside
    n, lab, st, _ = cv2.connectedComponentsWithStats(card.astype(np.uint8), connectivity=8)
    i = 1 + int(np.argmax(st[1:, 4]))
    card = lab == i
    ys, xs = np.where(card)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    rows = card.sum(1)
    body0 = int(np.argmax(rows >= 0.95 * rows.max()))  # first full-width row

    # 2. the art window: light area around the upper-middle of the card. Its
    # inner glow is coloured (pink, cyan), so it is flooded on brightness.
    cx = (x0 + x1) // 2
    cy = body0 + int((y1 - body0) * 0.30)
    win = flood(mean > 215, [(cx, cy)])
    win = cv2.dilate(win.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    wy, wx = np.where(win)
    print(f'  window px x {wx.min()}-{wx.max()} y {wy.min()}-{wy.max()}')

    # 3. alpha: page and window clear; near them, white fades out softly
    # (colour-to-alpha against white, so painted edges keep their colour)
    clear = outside | win
    near = cv2.dilate(clear.astype(np.uint8), np.ones((15, 15), np.uint8)) > 0
    whiteness = np.clip((lo - 150) / 100, 0, 1)
    alpha = np.ones((h, w), np.float32)
    alpha = np.where(near, 1 - whiteness, alpha)
    alpha = np.where(clear & (lo > 238), 0, alpha)
    # window glow stays as a light tint over the painting
    alpha = np.where(win, np.minimum(alpha, np.clip((255 - lo) / 120, 0, 0.85)), alpha)
    alpha = np.where(alpha < 0.05, 0, alpha)
    paint = (a - (1 - alpha[..., None]) * 255) / np.maximum(alpha[..., None], 1e-3)
    paint = np.clip(paint, 0, 255)
    rgba = np.dstack([paint, alpha * 255]).astype(np.uint8)
    rgba[~card & ~near] = 0

    # 4. the body to 880 x 1264, overhang on top at the same scale
    body = rgba[y0:y1, x0:x1]
    over = body0 - y0
    sy = H / (y1 - body0)
    top = round(over * sy)
    im = Image.fromarray(body, 'RGBA').resize((W, H + top), Image.LANCZOS)

    # measure the layout in card units (440 x 632, y from the body top)
    def cu(px, py):
        return round((px - x0) * W / (x1 - x0) / 2), round(((py - body0) * sy) / 2)
    l, t = cu(wx.min(), wy.min())
    r, b = cu(wx.max(), wy.max())
    print(f'  art window (card units) x {l}-{r} y {t}-{b}; overhang {top / 2:.0f} units')
    return im, top


def main() -> None:
    src = sys.argv[1]
    out_dir = sys.argv[2] if len(sys.argv) > 2 else OUT
    for f, name in SOURCES.items():
        print(name)
        im, top = cut(os.path.join(src, f))
        dst = os.path.join(out_dir, f'{name}.webp')
        im.save(dst, 'WEBP', quality=88, method=6, alpha_quality=90)
        print(f'  {im.width}x{im.height} (top {top}px) {os.path.getsize(dst) // 1024} KB')


if __name__ == '__main__':
    main()
