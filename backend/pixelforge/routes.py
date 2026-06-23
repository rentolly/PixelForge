from __future__ import annotations

from pathlib import Path
from typing import Any

from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS
from werkzeug.datastructures import FileStorage
from werkzeug.utils import secure_filename

from .config import Settings, get_settings
from .llm import build_asset_spec, spec_to_prompt
from .palette import parse_hex_palette
from .sdxl import SdxlGenerator


MODEL_SUFFIXES = {".safetensors", ".ckpt", ".pt"}
PALETTE_SUFFIXES = {".hex", ".txt"}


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


def _runtime_payload(settings: Settings, generator: SdxlGenerator) -> dict[str, Any]:
    return {
        **generator.runtime_status(),
        "ollama_base_url": settings.ollama_base_url,
        "ollama_model": settings.ollama_model,
        "base_model_candidates": _list_candidates(settings.model_search_dirs),
        "lora_candidates": _list_candidates(settings.lora_search_dirs),
    }


def _first_upload_dir(paths: list[Path], fallback: Path) -> Path:
    for directory in [*paths, fallback]:
        try:
            directory.mkdir(parents=True, exist_ok=True)
            return directory
        except OSError:
            continue
    raise RuntimeError("找不到可寫入的上傳目錄")


def _unique_path(directory: Path, filename: str) -> Path:
    safe_name = secure_filename(filename) or "upload"
    candidate = directory / safe_name
    if not candidate.exists():
        return candidate

    stem = candidate.stem
    suffix = candidate.suffix
    for index in range(2, 10_000):
        candidate = directory / f"{stem}-{index}{suffix}"
        if not candidate.exists():
            return candidate

    raise RuntimeError("無法建立不重複的檔名")


def _validate_upload(file: FileStorage, suffixes: set[str]) -> str:
    filename = file.filename or ""
    suffix = Path(filename).suffix.lower()
    if suffix not in suffixes:
        allowed = ", ".join(sorted(suffixes))
        raise ValueError(f"檔案格式不支援，請上傳 {allowed}")
    return filename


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
        return jsonify(_runtime_payload(settings, generator))

    @app.post("/api/upload/")
    def upload() -> Any:
        kind = str(request.form.get("kind", "")).strip()
        file = request.files.get("file")
        if file is None or not file.filename:
            return jsonify({"error": "請選擇要上傳的檔案"}), 400

        try:
            if kind == "base_model":
                filename = _validate_upload(file, MODEL_SUFFIXES)
                directory = _first_upload_dir(settings.model_search_dirs, Path("models"))
                path = _unique_path(directory, filename)
                file.save(path)
                return jsonify(
                    {
                        "kind": kind,
                        "filename": path.name,
                        "path": str(path),
                        "runtime": _runtime_payload(settings, generator),
                    }
                )

            if kind == "lora":
                filename = _validate_upload(file, MODEL_SUFFIXES)
                directory = _first_upload_dir(settings.lora_search_dirs, Path("loras"))
                path = _unique_path(directory, filename)
                file.save(path)
                return jsonify(
                    {
                        "kind": kind,
                        "filename": path.name,
                        "path": str(path),
                        "runtime": _runtime_payload(settings, generator),
                    }
                )

            if kind == "palette":
                filename = _validate_upload(file, PALETTE_SUFFIXES)
                content = file.read().decode("utf-8", errors="replace")
                colors = parse_hex_palette(content)
                directory = settings.output_dir / "palettes"
                directory.mkdir(parents=True, exist_ok=True)
                path = _unique_path(directory, filename)
                path.write_text(content, encoding="utf-8")
                return jsonify(
                    {
                        "kind": kind,
                        "filename": path.name,
                        "path": str(path),
                        "colors": colors,
                    }
                )

            return jsonify({"error": "未知的上傳類型"}), 400
        except ValueError as exc:
            return jsonify({"error": str(exc)}), 400
        except Exception as exc:
            return jsonify({"error": "上傳失敗", "detail": str(exc)}), 500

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
