"""Generate Sinag Lab PWA icons (PNG) from simple shapes. Run with the ml venv:
    ml/.venv/Scripts/python scripts/make_icons.py
"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / "apps" / "web" / "public"
TEAL, SUN, MIST = (15, 118, 110), (253, 224, 71), (236, 254, 255)


def icon(size: int, maskable: bool = False) -> Image.Image:
    img = Image.new("RGBA", (size, size), TEAL + (255,))
    d = ImageDraw.Draw(img)
    s = size / 64
    pad = 0 if not maskable else 6 * s  # keep content in the maskable safe zone
    scale = (size - 2 * pad) / size
    c = lambda v: pad + v * s * scale  # noqa: E731
    r = 11 * s * scale
    d.ellipse([c(32) - r, c(34) - r, c(32) + r, c(34) + r], fill=SUN)
    w = max(1, round(4 * s * scale))
    for x1, y1, x2, y2 in [(32, 8, 32, 16), (12, 16, 18, 22), (52, 16, 46, 22), (6, 34, 14, 34), (50, 34, 58, 34)]:
        d.line([c(x1), c(y1), c(x2), c(y2)], fill=SUN, width=w)
    d.line([c(22), c(50), c(42), c(50)], fill=MIST, width=w)
    return img


for size in (192, 512):
    icon(size).save(OUT / f"pwa-{size}x{size}.png")
icon(512, maskable=True).save(OUT / "pwa-maskable-512x512.png")
icon(180).convert("RGB").save(OUT / "apple-touch-icon.png")
print("icons written to", OUT)
