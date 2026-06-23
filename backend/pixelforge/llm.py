from __future__ import annotations

import json
from typing import Any

import requests

from .config import Settings
from .palette import normalize_hex_color


SYSTEM_PROMPT = """You are PixelForge's art director and prompt engineer.
Return one compact JSON object only. Do not use markdown.
The JSON must contain:
- subject: short English subject
- asset_type: character | item | environment | icon | tileset | ui
- camera: front | side | three-quarter | top-down | isometric
- mood: short English phrase
- palette: array of 4 to 8 color names
- style_tags: array of pixel-art style tags
- prompt: one strong SDXL prompt for pixel art generation
- negative_prompt: one comma-separated negative prompt
- postprocess_notes: array of concise notes for pixel cleanup

Optimize for small indie-game assets, crisp silhouettes, limited palettes,
visible pixel clusters, and clean sprite boundaries.
"""


def _palette_items(value: Any) -> list[str]:
    if isinstance(value, list):
        items = [str(item).strip() for item in value if str(item).strip()]
    else:
        items = [item.strip() for item in str(value).split(",") if item.strip()]

    return [normalize_hex_color(item) or item for item in items]


def _fallback_spec(brief: str, options: dict[str, Any]) -> dict[str, Any]:
    asset_type = options.get("asset_type") or "character"
    palette = options.get("palette") or "ember orange, teal metal, bone white, deep ink"
    palette_items = _palette_items(palette)

    return {
        "subject": brief.strip()[:96] or "fantasy game asset",
        "asset_type": asset_type,
        "camera": options.get("camera") or "three-quarter",
        "mood": "readable, game-ready, handcrafted",
        "palette": palette_items[:8] or ["ember orange", "teal", "bone white", "deep ink"],
        "style_tags": [
            "pixel art",
            "crisp sprite",
            "limited palette",
            "hard edges",
            "no anti-aliasing",
        ],
        "prompt": (
            f"{brief}, {asset_type} game asset, crisp pixel art sprite, "
            "limited palette, clean silhouette, readable at small size, "
            "handmade 16-bit game art, transparent-friendly background"
        ),
        "negative_prompt": (
            "photorealistic, blurry, smooth gradients, noisy texture, jpeg artifacts, "
            "text, watermark, logo, extra limbs, malformed anatomy, low contrast, nsfw"
        ),
        "postprocess_notes": ["quantize palette", "nearest-neighbor sprite resize"],
    }


def _extract_json(raw: str) -> dict[str, Any]:
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.strip("`")
        raw = raw.replace("json\n", "", 1).strip()

    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, dict) else {}
    except json.JSONDecodeError:
        pass

    start = raw.find("{")
    end = raw.rfind("}")
    if start >= 0 and end > start:
        try:
            parsed = json.loads(raw[start : end + 1])
            return parsed if isinstance(parsed, dict) else {}
        except json.JSONDecodeError:
            return {}

    return {}


def _normalize_spec(spec: dict[str, Any], brief: str, options: dict[str, Any]) -> dict[str, Any]:
    fallback = _fallback_spec(brief, options)
    normalized = {**fallback, **{key: value for key, value in spec.items() if value}}

    for key in ("palette", "style_tags", "postprocess_notes"):
        value = normalized.get(key)
        if isinstance(value, str):
            normalized[key] = [item.strip() for item in value.split(",") if item.strip()]
        elif not isinstance(value, list):
            normalized[key] = fallback[key]

    normalized["negative_prompt"] = ", ".join(
        part.strip()
        for part in [
            fallback["negative_prompt"],
            str(spec.get("negative_prompt", "")).strip(),
            str(options.get("negative_prompt", "")).strip(),
        ]
        if part.strip()
    )

    return normalized


def build_asset_spec(
    brief: str,
    options: dict[str, Any],
    settings: Settings,
) -> tuple[dict[str, Any], str]:
    if not options.get("use_llm", True):
        return _fallback_spec(brief, options), "fallback"

    user_prompt = {
        "brief": brief,
        "asset_type": options.get("asset_type"),
        "camera": options.get("camera"),
        "palette": options.get("palette"),
        "sprite_size": options.get("sprite_size"),
    }

    try:
        response = requests.post(
            f"{settings.ollama_base_url}/api/chat",
            json={
                "model": options.get("llm_model") or settings.ollama_model,
                "stream": False,
                "format": "json",
                "keep_alive": options.get("ollama_keep_alive") or settings.ollama_keep_alive,
                "messages": [
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {
                        "role": "user",
                        "content": (
                            "Create a generation spec for this pixel game asset:\n"
                            f"{json.dumps(user_prompt, ensure_ascii=False)}"
                        ),
                    },
                ],
            },
            timeout=settings.llm_timeout_seconds,
        )
        response.raise_for_status()
        content = response.json().get("message", {}).get("content", "")
        spec = _normalize_spec(_extract_json(content), brief, options)
        return spec, "ollama"
    except Exception as exc:  # Keep the app usable during model setup.
        spec = _fallback_spec(brief, options)
        spec["postprocess_notes"] = [
            *spec["postprocess_notes"],
            f"LLM fallback used: {exc.__class__.__name__}",
        ]
        return spec, "fallback"


def spec_to_prompt(spec: dict[str, Any], options: dict[str, Any]) -> str:
    prompt_parts = [
        str(spec.get("prompt", "")),
        f"{spec.get('camera', 'three-quarter')} view",
        f"palette: {', '.join(spec.get('palette', []))}",
        ", ".join(spec.get("style_tags", [])),
        "single centered asset",
        "clean readable silhouette",
        "pixel clusters and hard square edges",
    ]

    if options.get("transparent_background"):
        prompt_parts.append("plain high-contrast background for easy background removal")

    return ", ".join(part for part in prompt_parts if part)
