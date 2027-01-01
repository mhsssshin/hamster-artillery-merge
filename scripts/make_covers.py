#!/usr/bin/env python3
"""Compose CrazyGames covers from key art in store_assets/src/.

Outputs (title only, no tagline — docs/ART_DIRECTION.md A6):
  store_assets/cover_landscape_1920x1080.png
  store_assets/cover_square_800x800.png
  store_assets/cover_portrait_800x1200.png
  store_assets/src/cover_portrait_1080x1620.png (preview first frame)
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "store_assets" / "src"
OUT = ROOT / "store_assets"
FONT = "/usr/share/fonts/truetype/noto/NotoSans-Black.ttf"

LAND = next(SRC.glob("media-generation-vibrant-*.webp"))
PORT = next(SRC.glob("media-generation-vertical-*.webp"))


def title(img: Image.Image, cx: int, top: int, size: int) -> Image.Image:
    """Two-line HAMSTER / ARTILLERY, yellow fill, brown stroke, soft shadow."""
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    font = ImageFont.truetype(FONT, size)
    lines = ["HAMSTER", "ARTILLERY"]
    y = top
    for line in lines:
        w = d.textlength(line, font=font)
        x = cx - w / 2
        stroke = max(4, size // 14)
        d.text((x, y + stroke), line, font=font, fill=(60, 32, 10, 160),
               stroke_width=stroke, stroke_fill=(60, 32, 10, 160))
        d.text((x, y), line, font=font, fill=(255, 201, 60, 255),
               stroke_width=stroke, stroke_fill=(43, 33, 24, 255))
        y += int(size * 0.98)
    return Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")


def fit(img: Image.Image, w: int, h: int, focus_x=0.5, focus_y=0.5) -> Image.Image:
    scale = max(w / img.width, h / img.height)
    nw, nh = round(img.width * scale), round(img.height * scale)
    img = img.resize((nw, nh), Image.LANCZOS)
    x = min(max(0, round((nw - w) * focus_x)), nw - w)
    y = min(max(0, round((nh - h) * focus_y)), nh - h)
    return img.crop((x, y, x + w, y + h))


def main() -> None:
    land = Image.open(LAND).convert("RGB")
    port = Image.open(PORT).convert("RGB")

    c = title(fit(land, 1920, 1080), cx=620, top=36, size=150)
    c.save(OUT / "cover_landscape_1920x1080.png")

    c = title(fit(land, 800, 800, focus_x=0.38), cx=400, top=24, size=96)
    c.save(OUT / "cover_square_800x800.png")

    c = title(fit(port, 800, 1200), cx=400, top=30, size=104)
    c.save(OUT / "cover_portrait_800x1200.png")

    c = title(fit(port, 1080, 1620), cx=540, top=40, size=140)
    c.save(SRC / "cover_portrait_1080x1620.png")

    for p in sorted(OUT.glob("cover_*.png")):
        print(p.name, Image.open(p).size, p.stat().st_size)


if __name__ == "__main__":
    main()
