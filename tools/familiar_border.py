# Familiar cut-outs: swap the white sticker border for a thin dark outline (Khen 2026-12-09).
# usage: python3 tools/familiar_border.py in.webp out.webp [outline_px=3] [pocket_px=250] [debug.png|""] [no_opening=1] [no_band=1]
# no_band=1: the art has no white sticker border (e.g. the PRO/MAX evolution set), only add the outline.
# Pockets = enclosed pure-white sticker fill (e.g. between arm and wing); use pocket_px 999999 for
# white-furred/glassy familiars (frost_ferret, static_eel, mirror_magpie) and 40 for rage_imp.
# Needs numpy, scipy, Pillow.
import sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
src, dst = sys.argv[1], sys.argv[2]
POCKET = int(sys.argv[4]) if len(sys.argv)>4 else 250
NOOPEN = int(sys.argv[6]) if len(sys.argv)>6 else 0
NOBAND = int(sys.argv[7]) if len(sys.argv)>7 else 0
T = float(sys.argv[3]) if len(sys.argv)>3 else 3.0
im = np.array(Image.open(src).convert('RGBA')).astype(np.float32)
rgb, a = im[...,:3], im[...,3]/255
solid = a > 0.5
# distance (px) from the transparent outside
d_out = nd.distance_transform_edt(solid)
mn = rgb.min(-1); mx = rgb.max(-1)
whitish = (mn > 170) & (mx - mn < 60)
# white sticker band: whitish pixels connected to the outer edge, within 20px of it
seed = whitish & (d_out <= 3) & solid
cand = whitish & (d_out <= 20) & solid
lab, _ = nd.label(cand)
ids = np.unique(lab[seed]); ids = ids[ids > 0]
band = np.isin(lab, ids)
# enclosed white sticker pockets (e.g. between an arm and a wing): big, pure white, no ink texture
pure = solid & (mn > 228) & (mx - mn < 22) & ~band
plab, pn = nd.label(pure)
added = []
for i in range(1, pn+1):
    m = plab == i
    if m.sum() >= POCKET:
        band |= nd.binary_dilation(m, iterations=2) & whitish
        added.append(int(m.sum()))
if NOBAND: band[:] = False
print('pockets', added)
if len(sys.argv)>5 and sys.argv[5]:
    dbg=im.copy(); pk=np.zeros_like(solid)
    for i in range(1,pn+1):
        m=plab==i
        if m.sum()>=POCKET: pk|=m
    dbg[pk]=[0,255,0,255]; Image.fromarray(dbg.astype(np.uint8),'RGBA').save(sys.argv[5])
creature = solid & ~band
# drop the light anti-aliased fringe between band and ink: erode by 1px where it touches the band
near_band = nd.binary_dilation(band, iterations=1)
fringe = near_band & creature & (mn > 120)
creature &= ~fringe
if NOOPEN == 0: creature = nd.binary_opening(creature, iterations=1) | (creature & (d_out > 25))
# drop tiny specks
lab, n = nd.label(creature)
if n:
    sizes = nd.sum(creature, lab, range(1, n+1))
    creature = np.isin(lab, 1 + np.nonzero(sizes >= 12)[0])
# new alpha: creature plus a T px dark outline, soft edge
dist = nd.distance_transform_edt(~creature)
new_a = np.clip(T + 0.5 - dist, 0, 1)
new_a = np.maximum(new_a, creature.astype(np.float32))
out = np.zeros_like(im)
ink = np.array([18, 14, 22], np.float32)
out[...,:3] = np.where(creature[...,None], rgb, ink)
out[...,3] = new_a * 255
# crop margin unchanged (keep image size)
Image.fromarray(out.round().astype(np.uint8), 'RGBA').save(dst, 'WEBP', quality=90, method=6)
print(src, 'band px', int(band.sum()), 'mean band width', round(float(d_out[band].max()) if band.any() else 0,1))
