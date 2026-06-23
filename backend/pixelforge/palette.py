from __future__ import annotations

import re

HEX_PATTERN = re.compile(r"^#?([0-9a-fA-F]{6})$")


def normalize_hex_color(value: object) -> str | None:
    text = str(value).strip()
    match = HEX_PATTERN.match(text)
    if not match:
        return None
    return f"#{match.group(1).lower()}"


def parse_hex_palette(text: str) -> list[str]:
    colors: list[str] = []
    seen: set[str] = set()

    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line or line.startswith(";") or line.startswith("//"):
            continue
        color = normalize_hex_color(line)
        if color and color not in seen:
            colors.append(color)
            seen.add(color)

    if not colors:
        raise ValueError("找不到可用的 6 位 hex 色碼")

    return colors
