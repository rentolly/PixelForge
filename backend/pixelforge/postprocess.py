from __future__ import annotations

from pathlib import Path
from typing import Iterable

from PIL import Image

from .palette import normalize_hex_color


def _color_distance(a: Iterable[int], b: Iterable[int]) -> int:
    ar, ag, ab = list(a)[:3]
    br, bg, bb = list(b)[:3]
    return abs(ar - br) + abs(ag - bg) + abs(ab - bb)


def make_corner_color_transparent(image: Image.Image, tolerance: int = 42) -> Image.Image:
    rgba = image.convert("RGBA")
    background = rgba.getpixel((0, 0))[:3]
    pixels = []

    for pixel in rgba.getdata():
        if _color_distance(pixel[:3], background) <= tolerance:
            pixels.append((pixel[0], pixel[1], pixel[2], 0))
        else:
            pixels.append(pixel)

    rgba.putdata(pixels)
    return rgba


def quantize_palette(image: Image.Image, colors: int) -> Image.Image:
    colors = max(2, min(int(colors), 256))
    return image.convert("P", palette=Image.Palette.ADAPTIVE, colors=colors).convert("RGBA")


def _hex_to_rgb(color: str) -> tuple[int, int, int] | None:
    normalized = normalize_hex_color(color)
    if normalized is None:
        return None
    return (
        int(normalized[1:3], 16),
        int(normalized[3:5], 16),
        int(normalized[5:7], 16),
    )


def quantize_to_fixed_palette(image: Image.Image, palette: list[str]) -> Image.Image:
    colors = [rgb for color in palette if (rgb := _hex_to_rgb(color)) is not None]
    if not colors:
        return image.convert("RGBA")

    colors = colors[:256]
    palette_bytes: list[int] = []
    for red, green, blue in colors:
        palette_bytes.extend([red, green, blue])
    palette_bytes.extend([0] * (768 - len(palette_bytes)))

    palette_image = Image.new("P", (1, 1))
    palette_image.putpalette(palette_bytes)

    rgba = image.convert("RGBA")
    alpha = rgba.getchannel("A")
    quantized = rgba.convert("RGB").quantize(
        palette=palette_image,
        dither=Image.Dither.NONE,
    ).convert("RGBA")
    quantized.putalpha(alpha)
    return quantized


def pixel_resize(image: Image.Image, size: int) -> Image.Image:
    size = max(16, min(int(size), 256))
    square = image.convert("RGBA")
    width, height = square.size
    crop_size = min(width, height)
    left = (width - crop_size) // 2
    top = (height - crop_size) // 2
    square = square.crop((left, top, left + crop_size, top + crop_size))
    return square.resize((size, size), Image.Resampling.NEAREST)


def save_asset_versions(
    image: Image.Image,
    output_dir: Path,
    asset_id: str,
    sprite_size: int,
    palette_colors: int,
    transparent_background: bool,
    palette: list[str] | None = None,
) -> dict[str, str]:
    output_dir.mkdir(parents=True, exist_ok=True)

    render = image.convert("RGBA")
    if transparent_background:
        render = make_corner_color_transparent(render)

    sprite_base = pixel_resize(render, sprite_size)
    sprite = (
        quantize_to_fixed_palette(sprite_base, palette)
        if palette
        else quantize_palette(sprite_base, palette_colors)
    )
    preview_scale = max(2, 512 // max(16, sprite_size))
    preview = sprite.resize(
        (sprite.width * preview_scale, sprite.height * preview_scale),
        Image.Resampling.NEAREST,
    )

    raw_name = f"{asset_id}_render.png"
    sprite_name = f"{asset_id}_sprite.png"
    preview_name = f"{asset_id}_preview.png"

    render.save(output_dir / raw_name)
    sprite.save(output_dir / sprite_name)
    preview.save(output_dir / preview_name)

    return {
        "render_filename": raw_name,
        "sprite_filename": sprite_name,
        "preview_filename": preview_name,
    }
