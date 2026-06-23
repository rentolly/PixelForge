from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


def _bool_env(name: str, default: bool = False) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _split_paths(value: str) -> list[Path]:
    return [Path(item).expanduser() for item in value.split(":") if item.strip()]


@dataclass(frozen=True)
class Settings:
    output_dir: Path
    frontend_origin: str
    ollama_base_url: str
    ollama_model: str
    ollama_keep_alive: str
    default_base_model: str
    default_lora_model: str
    model_search_dirs: list[Path]
    lora_search_dirs: list[Path]
    mock_generation: bool
    llm_timeout_seconds: int


def get_settings() -> Settings:
    output_dir = Path(os.getenv("OUTPUT_DIR", "outputs")).expanduser().resolve()
    output_dir.mkdir(parents=True, exist_ok=True)

    return Settings(
        output_dir=output_dir,
        frontend_origin=os.getenv("FRONTEND_ORIGIN", "http://localhost:3000"),
        ollama_base_url=os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/"),
        ollama_model=os.getenv("OLLAMA_MODEL", "qwen3.6:35b"),
        ollama_keep_alive=os.getenv("OLLAMA_KEEP_ALIVE", "0s"),
        default_base_model=os.getenv(
            "SDXL_BASE_MODEL",
            "stabilityai/stable-diffusion-xl-base-1.0",
        ),
        default_lora_model=os.getenv("SDXL_LORA_MODEL", ""),
        model_search_dirs=_split_paths(os.getenv("MODEL_SEARCH_DIRS", "/models:models")),
        lora_search_dirs=_split_paths(os.getenv("LORA_SEARCH_DIRS", "/loras:loras")),
        mock_generation=_bool_env("PIXELFORGE_MOCK", False),
        llm_timeout_seconds=int(os.getenv("LLM_TIMEOUT_SECONDS", "90")),
    )
