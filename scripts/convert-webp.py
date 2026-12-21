"""Convert calendar artwork with Pillow when ImageMagick is unavailable."""

from __future__ import annotations

import sys
from pathlib import Path

from PIL import Image


def _edge_dark_fraction(image: Image.Image, axis: str, index: int, thresh: int = 18) -> float:
    pixels = image.load()
    width, height = image.size
    if axis == "row":
        dark = sum(
            1
            for x in range(width)
            if pixels[x, index][0] <= thresh and pixels[x, index][1] <= thresh and pixels[x, index][2] <= thresh
        )
        return dark / width
    dark = sum(
        1
        for y in range(height)
        if pixels[index, y][0] <= thresh and pixels[index, y][1] <= thresh and pixels[index, y][2] <= thresh
    )
    return dark / height


def crop_letterbox(image: Image.Image, frac: float = 0.92) -> Image.Image:
    """Remove near-black Steam letterbox bars so calendar cover crops stay filled."""
    width, height = image.size
    top = 0
    while top < height and _edge_dark_fraction(image, "row", top) > frac:
        top += 1
    bottom = 0
    while bottom < height and _edge_dark_fraction(image, "row", height - 1 - bottom) > frac:
        bottom += 1
    left = 0
    while left < width and _edge_dark_fraction(image, "col", left) > frac:
        left += 1
    right = 0
    while right < width and _edge_dark_fraction(image, "col", width - 1 - right) > frac:
        right += 1
    # Keep the original frame if the detected bars would discard too much of the capture.
    if top + bottom > height * 0.35 or left + right > width * 0.2:
        return image
    if top or bottom or left or right:
        return image.crop((left, top, width - right, height - bottom))
    return image


def convert(kind: str, source: Path, target: Path) -> None:
    image = Image.open(source)
    if image.mode not in {"RGB", "L"}:
        image = image.convert("RGB")
    if kind == "scene":
        image = crop_letterbox(image)
        image.thumbnail((1400, 1400), Image.Resampling.LANCZOS)
        image.save(target, "WEBP", quality=72, method=6)
        return
    if kind == "thumb":
        image.thumbnail((320, 220), Image.Resampling.LANCZOS)
        image.save(target, "WEBP", quality=76, method=6)
        return
    raise SystemExit(f"Unknown conversion kind: {kind}")


def main() -> None:
    if len(sys.argv) != 4:
        raise SystemExit("Usage: convert-webp.py <scene|thumb> <source> <target>")
    convert(sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3]))


if __name__ == "__main__":
    main()
