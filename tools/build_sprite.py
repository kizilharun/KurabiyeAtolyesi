"""Yatay bir karakter şeridini temiz, hizalı bir yürüyüş sprite sheet'ine çevirir.

Kullanım:  python tools/build_sprite.py tools/character-source.png public/assets/character.png [yükseklik]
- Kareleri (şeffaf boşluklarla ayrılmış) otomatik bulur
- Küçük kopuk lekeleri siler, yarı saydam kenarlardaki renkli haleyi (kırmızı/siyah saçak) temizler
- Kareleri ayak hizasına göre alta, baş/gövde merkezine göre ortaya hizalar
- Eşit hücreli yatay şerit üretir ve Character.js için hücre oranını yazdırır
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

src, dst = sys.argv[1], sys.argv[2]
OUT_H = int(sys.argv[3]) if len(sys.argv) > 3 else 640
im = np.array(Image.open(src).convert("RGBA")).astype(np.float32)
alpha = im[:, :, 3]

# 1) Kare sütunları
cols = (alpha > 60).sum(0)
runs, inrun = [], False
for x, c in enumerate(cols):
    if c > 20 and not inrun:
        s, inrun = x, True
    elif c <= 20 and inrun:
        if x - s > 60:
            runs.append((s, x))
        inrun = False
if inrun:
    runs.append((s, len(cols)))
print("kareler:", runs)

frames = []
for x0, x1 in runs:
    x0, x1 = max(0, x0 - 20), min(im.shape[1], x1 + 20)
    f = im[:, x0:x1].copy()
    a = f[:, :, 3]
    # 2) en büyük parça + ona yakın büyük parçalar (tepsi vb.) kalır, lekeler gider
    mask = a > 40
    lab, n = ndimage.label(mask)
    sizes = ndimage.sum(mask, lab, range(1, n + 1))
    keep = np.zeros_like(mask)
    big = sizes.max()
    for i, sz in enumerate(sizes, 1):
        if sz > big * 0.004:
            keep |= lab == i
    keep = ndimage.binary_dilation(keep, iterations=2)
    a = np.where(keep, a, 0)
    # 3) kenarı hafif içeri çek + yumuşat: saçaklı en dış piksel halkası gider
    solid = a > 200
    inner = ndimage.binary_erosion(a > 90, iterations=1)
    a = np.where(inner | solid, a, 0)
    a = ndimage.gaussian_filter(a, 0.6)
    a = np.where(a < 12, 0, a)
    # 4) renk arındırma: yarı saydam piksellerin rengini en yakın tam opak pikselden al
    opaque = f[:, :, 3] > 245
    _, (iy, ix) = ndimage.distance_transform_edt(~opaque, return_indices=True)
    rgb = f[:, :, :3][iy, ix]
    f[:, :, :3] = np.where((a < 245)[..., None], rgb, f[:, :, :3])
    f[:, :, 3] = a
    ys, xs = np.where(a > 30)
    frames.append((f, ys.min(), ys.max(), xs.min(), xs.max()))

# 5) hizalama
N = len(frames)
pad = 16
def center(f, y0, y1):
    a = f[:, :, 3] > 30
    top = a[y0 : y0 + (y1 - y0) // 2]  # baş + gövde: kareler arasında sallanmasın
    return int(np.mean(np.where(top)[1]))
# hücre, merkezden en uzak kenarın (ör. tepsi) iki katı genişlikte olsun: hiçbir şey kesilmesin
half = max(max(center(f, y0, y1) - fx0, fx1 - center(f, y0, y1)) for f, y0, y1, fx0, fx1 in frames)
cell_w = half * 2 + pad * 2
cell_h = max(y1 - y0 for _, y0, y1, _, _ in frames) + pad * 2
sheet = np.zeros((cell_h, cell_w * N, 4), np.float32)
for i, (f, y0, y1, fx0, fx1) in enumerate(frames):
    cx = center(f, y0, y1)
    crop = f[y0 : y1 + 1]
    h, w = crop.shape[:2]
    oy = cell_h - pad - h
    ox = i * cell_w + cell_w // 2 - cx
    dx0, sx0 = ox, 0
    if dx0 < i * cell_w:
        sx0 = i * cell_w - dx0
        dx0 = i * cell_w
    dx1 = min(ox + w, (i + 1) * cell_w)
    sheet[oy : oy + h, dx0:dx1] = crop[:, sx0 : sx0 + (dx1 - dx0)]

out = Image.fromarray(sheet.clip(0, 255).astype(np.uint8))
scale = OUT_H / cell_h
out = out.resize((round(cell_w * scale) * N, OUT_H), Image.LANCZOS)
out.save(dst, optimize=True)
print(f"kaydedildi {dst} {out.size}  FRAMES={N}  CELL_ASPECT={round(cell_w * scale)}/{OUT_H}")
