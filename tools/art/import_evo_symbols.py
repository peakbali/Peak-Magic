"""Cut the three familiar evolution emblems out of Khen's painted sheet.

Usage:  python3 tools/art/import_evo_symbols.py "<sheet.jpeg>" [out_dir]

The sheet shows three glowing emblems side by side on a dark background (gold,
blue, red) with a word plaque under each; the plaques are left out. GrabCut
separates each emblem from its glow, holes inside the emblem are filled, and
the result is centred on a square and saved as src/art/ui/evo_<stage>.webp
(stage 0 = first form, 1 = second, 2 = third).
"""
import os
import sys

import cv2
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'art', 'ui')
SIZE = 192
# x0, y0, x1, y1 around each emblem, as shares of the sheet
BOXES = [(0.064, 0.255, 0.317, 0.700), (0.370, 0.228, 0.631, 0.711), (0.668, 0.204, 0.950, 0.715)]


def cut(img: np.ndarray, box: tuple[float, float, float, float]) -> Image.Image:
    H, W = img.shape[:2]
    m = 30
    x0, y0, x1, y1 = int(box[0] * W) - m, int(box[1] * H) - m, int(box[2] * W) + m, int(box[3] * H) + m
    crop = img[y0:y1, x0:x1]
    h, w = crop.shape[:2]
    mask = np.full((h, w), cv2.GC_PR_FGD, np.uint8)
    mask[:m], mask[-m:], mask[:, :m], mask[:, -m:] = (cv2.GC_BGD,) * 4
    # sure background: far corners; sure emblem: the round middle
    yy, xx = np.mgrid[:h, :w]
    d = np.hypot((xx - w / 2) / (w / 2 - m), (yy - h / 2) / (h / 2 - m))
    mask[d > 1.25] = cv2.GC_BGD
    mask[(d > 0.93) & (d <= 1.25) & (mask != cv2.GC_BGD)] = cv2.GC_PR_BGD
    mask[d < 0.72] = cv2.GC_FGD
    # a crisp painted edge is emblem, a smooth glow is not
    g = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY).astype(np.float32)
    grad = cv2.GaussianBlur(np.hypot(cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1)), (0, 0), 3)
    mask[(grad > 60) & (mask == cv2.GC_PR_BGD)] = cv2.GC_PR_FGD
    mask[(grad < 12) & (mask == cv2.GC_PR_FGD) & (d > 0.8)] = cv2.GC_PR_BGD
    cv2.grabCut(crop, mask, None, np.zeros((1, 65)), np.zeros((1, 65)), 8, cv2.GC_INIT_WITH_MASK)
    keep = np.isin(mask, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8)
    keep = cv2.morphologyEx(keep, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    _, lab, st, _ = cv2.connectedComponentsWithStats(keep, connectivity=8)
    keep = (lab == 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))).astype(np.uint8)
    # fill pinholes, keep the real gaps between feathers and ring
    _, lab, st, _ = cv2.connectedComponentsWithStats(1 - keep, connectivity=4)
    for k in range(1, len(st)):
        if st[k, cv2.CC_STAT_AREA] < 400:
            keep[lab == k] = 1
    a = cv2.GaussianBlur(keep.astype(np.float32), (0, 0), 1.2)
    ys, xs = np.where(a > 0.05)
    rgba = np.dstack([crop[..., ::-1], (a * 255).astype(np.uint8)])[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    im = Image.fromarray(rgba, 'RGBA')
    side = max(im.size) + 8
    sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    sq.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
    return sq.resize((SIZE, SIZE), Image.LANCZOS)


def main() -> None:
    out = sys.argv[2] if len(sys.argv) > 2 else OUT
    os.makedirs(out, exist_ok=True)
    img = np.asarray(Image.open(sys.argv[1]).convert('RGB'))[..., ::-1].copy()
    for i, box in enumerate(BOXES):
        cut(img, box).save(os.path.join(out, f'evo_{i}.webp'), quality=92, method=6)


if __name__ == '__main__':
    main()
