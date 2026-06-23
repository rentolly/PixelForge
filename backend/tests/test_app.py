from io import BytesIO
from pathlib import Path

from pixelforge.config import Settings
from pixelforge.routes import create_app


def make_settings(tmp_path: Path) -> Settings:
    return Settings(
        output_dir=tmp_path,
        frontend_origin="http://localhost:3000",
        ollama_base_url="http://localhost:11434",
        ollama_model="qwen3.5:9b",
        ollama_keep_alive="0s",
        default_base_model="stabilityai/stable-diffusion-xl-base-1.0",
        default_lora_model="",
        model_search_dirs=[tmp_path / "models"],
        lora_search_dirs=[tmp_path / "loras"],
        mock_generation=True,
        llm_timeout_seconds=1,
    )


def test_health_returns_runtime_status(tmp_path):
    app = create_app(make_settings(tmp_path))
    client = app.test_client()

    response = client.get("/api/health/")

    assert response.status_code == 200
    body = response.get_json()
    assert body["status"] == "ok"
    assert body["service"] == "pixelforge-backend"
    assert body["ollama_model"] == "qwen3.5:9b"


def test_generate_mock_asset_writes_outputs(tmp_path):
    app = create_app(make_settings(tmp_path))
    client = app.test_client()

    response = client.post(
        "/api/generate/",
        json={
            "brief": "32x32 fire mage for a roguelike",
            "asset_type": "character",
            "sprite_size": 32,
            "palette_colors": 16,
            "use_llm": False,
            "mock": True,
        },
    )

    assert response.status_code == 200
    body = response.get_json()
    assert body["mock"] is True
    assert body["sprite_url"].endswith("_sprite.png")
    assert (tmp_path / body["sprite_filename"]).exists()
    assert (tmp_path / body["preview_filename"]).exists()


def test_upload_palette_file_returns_colors(tmp_path):
    app = create_app(make_settings(tmp_path))
    client = app.test_client()

    response = client.post(
        "/api/upload/",
        data={
            "kind": "palette",
            "file": (BytesIO(b"66382e\n2d4d26\n#5d804d\n"), "faded.hex"),
        },
        content_type="multipart/form-data",
    )

    assert response.status_code == 200
    body = response.get_json()
    assert body["colors"] == ["#66382e", "#2d4d26", "#5d804d"]


def test_upload_base_model_updates_runtime_candidates(tmp_path):
    app = create_app(make_settings(tmp_path))
    client = app.test_client()

    response = client.post(
        "/api/upload/",
        data={
            "kind": "base_model",
            "file": (BytesIO(b"model-bytes"), "demo.safetensors"),
        },
        content_type="multipart/form-data",
    )

    assert response.status_code == 200
    body = response.get_json()
    assert body["path"].endswith("demo.safetensors")
    assert any(
        candidate.endswith("demo.safetensors")
        for candidate in body["runtime"]["base_model_candidates"]
    )


def test_upload_lora_updates_runtime_candidates(tmp_path):
    app = create_app(make_settings(tmp_path))
    client = app.test_client()

    response = client.post(
        "/api/upload/",
        data={
            "kind": "lora",
            "file": (BytesIO(b"lora-bytes"), "pixel-style.safetensors"),
        },
        content_type="multipart/form-data",
    )

    assert response.status_code == 200
    body = response.get_json()
    assert body["path"].endswith("pixel-style.safetensors")
    assert any(
        candidate.endswith("pixel-style.safetensors")
        for candidate in body["runtime"]["lora_candidates"]
    )
