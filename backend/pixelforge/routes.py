from __future__ import annotations

from pathlib import Path
from typing import Any

from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS

from .config import Settings, get_settings
from .llm import build_asset_spec, spec_to_prompt
from .sdxl import SdxlGenerator


def _list_candidates(paths: list[Path]) -> list[str]:
    candidates: list[str] = []
    for directory in paths:
        if not directory.exists():
            continue
        for path in sorted(directory.iterdir()):
            if path.is_dir() or path.suffix.lower() in {".safetensors", ".ckpt", ".pt"}:
                candidates.append(str(path))
    return candidates


def _asset_urls(result: dict[str, Any]) -> dict[str, str]:
    return {
        "render_url": f"/outputs/{result['render_filename']}",
        "sprite_url": f"/outputs/{result['sprite_filename']}",
        "preview_url": f"/outputs/{result['preview_filename']}",
    }


def create_app(settings: Settings | None = None) -> Flask:
    settings = settings or get_settings()
    app = Flask(__name__)
    CORS(app, resources={r"/api/*": {"origins": [settings.frontend_origin, "*"]}})
    generator = SdxlGenerator(settings)

    @app.get("/api/health/")
    def health() -> Any:
        return jsonify(
            {
                "status": "ok",
                "service": "pixelforge-backend",
                "ollama_model": settings.ollama_model,
                **generator.runtime_status(),
            }
        )

    @app.get("/api/runtime/")
    def runtime() -> Any:
        return jsonify(
            {
                **generator.runtime_status(),
                "ollama_base_url": settings.ollama_base_url,
                "ollama_model": settings.ollama_model,
                "base_model_candidates": _list_candidates(settings.model_search_dirs),
                "lora_candidates": _list_candidates(settings.lora_search_dirs),
            }
        )

    @app.post("/api/generate/")
    def generate() -> Any:
        payload = request.get_json(silent=True) or {}
        brief = str(payload.get("brief", "")).strip()
        if len(brief) < 4:
            return jsonify({"error": "素材描述至少需要 4 個字元"}), 400

        spec, llm_source = build_asset_spec(brief, payload, settings)
        prompt = str(payload.get("prompt_override") or spec_to_prompt(spec, payload))
        negative_prompt = str(spec.get("negative_prompt", ""))
        try:
            result = generator.generate(prompt, negative_prompt, spec, payload)
        except Exception as exc:
            return (
                jsonify(
                    {
                        "error": "生成失敗",
                        "detail": str(exc),
                        "runtime": generator.runtime_status(),
                    }
                ),
                500,
            )

        return jsonify(
            {
                **result,
                **_asset_urls(result),
                "llm_source": llm_source,
                "runtime": generator.runtime_status(),
            }
        )

    @app.post("/api/unload/")
    def unload() -> Any:
        generator.unload()
        return jsonify({"status": "ok", "runtime": generator.runtime_status()})

    @app.get("/outputs/<path:filename>")
    def outputs(filename: str) -> Any:
        return send_from_directory(settings.output_dir, filename)

    return app
