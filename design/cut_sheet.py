# Cuts Tink poses/expressions out of design/tink/sheet.png into transparent PNGs in img/tink/.
import numpy as np
from PIL import Image
from scipy import ndimage
im = np.array(Image.open('design/tink/sheet.png').convert('RGB')).astype(int)
H, W, _ = im.shape
# background = near-white pixels connected to the border
nearwhite = (im.min(axis=2) > 236)
lab, n = ndimage.label(nearwhite)
border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
bg = np.isin(lab, list(border))
# also treat near-white enclosed gaps (between arm and body) larger than 400px as background
for i in range(1, n + 1):
    if i in border: continue
    m = lab == i
    if m.sum() > 400: bg |= m
# hand-picked gaps (between neck and ponytail on the full-body view)
for (sx, sy) in [(236, 180), (222, 172)]:
    if lab[sy, sx]: bg |= lab == lab[sy, sx]
alpha = np.where(bg, 0, 255).astype(np.uint8)
# soften the edge a bit: pixels next to bg get partial alpha by whiteness
edge = ndimage.binary_dilation(bg, iterations=1) & ~bg
whiteness = (im.min(axis=2) - 200).clip(0, 55) / 55
alpha[edge] = (255 * (1 - whiteness[edge] * 0.8)).astype(np.uint8)
rgba = np.dstack([im.astype(np.uint8), alpha])

CROPS = {
    'full': (20, 0, 360, 670),
    'determined': (10, 675, 275, 1024),
    'shout': (272, 675, 515, 1024),
    'smirk': (508, 675, 742, 1024),
    'cheer': (740, 675, 1030, 1024),
    'worried': (1025, 675, 1275, 1024),
    'sleepy': (1268, 675, 1536, 1024),
}
for name, (x0, y0, x1, y1) in CROPS.items():
    a = rgba[y0:y1, x0:x1].copy()
    m = a[:, :, 3] > 0
    lab2, n2 = ndimage.label(m)
    if n2:
        sizes = ndimage.sum(m, lab2, range(1, n2 + 1))
        keep = np.argmax(sizes) + 1
        # keep largest blob plus any blob at least 3% of it (e.g. a detached fist or wing)
        keepset = [i + 1 for i, s in enumerate(sizes) if s >= sizes.max() * 0.03]
        a[~np.isin(lab2, keepset), 3] = 0
    img = Image.fromarray(a, 'RGBA')
    img = img.crop(img.getbbox())
    target_h = 640 if name == 'full' else 320
    if img.height > target_h:
        img = img.resize((round(img.width * target_h / img.height), target_h), Image.LANCZOS)
    img.save(f'img/tink/{name}.png', optimize=True)
    print(name, img.size)
