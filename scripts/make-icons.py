"""앱 아이콘 만들기: 짙은 남색 바탕에 건반 세 개가 켜진 모양 (글자 없음)."""
import sys
from PIL import Image, ImageDraw

def icon(size: int, path: str, pad_ratio: float = 0.0):
    img = Image.new("RGB", (size, size), (16, 20, 38))
    d = ImageDraw.Draw(img)
    pad = int(size * (0.16 + pad_ratio))
    w = size - 2 * pad
    top = pad + int(w * 0.12)
    bottom = size - pad - int(w * 0.06)
    n = 7
    kw = w / n
    lit = {1, 3, 5}
    for i in range(n):
        x0 = pad + i * kw + kw * 0.06
        x1 = pad + (i + 1) * kw - kw * 0.06
        color = (232, 180, 76) if i in lit else (244, 238, 226)
        d.rounded_rectangle([x0, top, x1, bottom], radius=max(2, int(kw * 0.18)), fill=color)
    for i in (0, 1, 3, 4, 5):
        cx = pad + (i + 1) * kw
        bw = kw * 0.58
        d.rounded_rectangle([cx - bw / 2, top, cx + bw / 2, top + (bottom - top) * 0.58], radius=max(2, int(bw * 0.2)), fill=(16, 20, 38))
    img.save(path)

out = sys.argv[1]
icon(512, f"{out}/icon-512.png")
icon(192, f"{out}/icon-192.png")
icon(512, f"{out}/icon-maskable-512.png", pad_ratio=0.06)
icon(180, f"{out}/apple-icon.png")
