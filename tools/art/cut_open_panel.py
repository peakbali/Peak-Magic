"""Makes panel_open.webp from panel_dark.webp: the same painted frame and gold
corners, with the brown fill replaced by a see-through dark one.

    python3 tools/art/cut_open_panel.py   (needs pillow, numpy, scipy)
"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

UI = Path(__file__).resolve().parents[2] / 'src/art/ui'
FILL = (10, 7, 12)
ALPHA = 150  # of 255

im = np.asarray(Image.open(UI / 'panel_dark.webp').convert('RGBA')).astype(np.int16)
rgb = im[..., :3]
# the fill is a smooth brown: near its own heavy blur, unlike ink lines and gold
blur = np.stack([nd.median_filter(rgb[..., c], 61) for c in range(3)], -1)
flat = np.abs(rgb - blur).max(-1) < 26
lab, _ = nd.label(nd.binary_opening(flat, iterations=1))
inside = lab == lab[lab.shape[0] // 2, lab.shape[1] // 2]
# close specks, then reach into the soft edge of the ink lines
inside = nd.binary_dilation(nd.binary_closing(inside, iterations=2), iterations=2)
cover = nd.gaussian_filter(inside.astype(float), 0.8)[..., None]

out = im.astype(float)
fill = np.array([*FILL, ALPHA], float)
out = out * (1 - cover) + fill * cover
Image.fromarray(out.round().clip(0, 255).astype(np.uint8), 'RGBA').save(UI / 'panel_open.webp', quality=92, method=6)
print(f'fill cut: {inside.mean():.0%} of the panel')
