# PixelForge Backend

Flask inference API for PixelForge. The backend asks Ollama `qwen3.6:35b` to turn a natural-language asset request into a structured generation spec, then uses SDXL with an optional LoRA to render and post-process a pixel-art sprite.

## Stack

- Flask 3
- uv
- Ollama chat API
- Hugging Face diffusers SDXL pipeline
- PyTorch CUDA on the local RTX 5070 Ti
- Pillow post-processing

## API

```text
GET  /api/health/
GET  /api/runtime/
POST /api/generate/
POST /api/unload/
GET  /outputs/<filename>
```

`POST /api/generate/` accepts:

```json
{
  "brief": "32x32 fire mage for a roguelike",
  "asset_type": "character",
  "base_model": "stabilityai/stable-diffusion-xl-base-1.0",
  "lora_model": "/loras/pixel-art-xl.safetensors",
  "lora_scale": 0.8,
  "width": 768,
  "height": 768,
  "steps": 28,
  "guidance_scale": 7,
  "sprite_size": 64,
  "palette_colors": 32,
  "transparent_background": true,
  "use_llm": true,
  "mock": false
}
```

The response includes the LLM spec, the final SDXL prompt, generated filenames, and URLs for the render, sprite, and preview.

## Local Development

```bash
cd backend
uv sync
uv run flask --app app run --debug --host 0.0.0.0 --port 8000
```

Install the diffusion runtime for SDXL generation:

```bash
uv sync --extra sdxl
```

For a fast API smoke test without loading SDXL:

```bash
PIXELFORGE_MOCK=1 uv run pytest
```

## Model Configuration

The frontend can override `base_model` and `lora_model` per request. Defaults are controlled by environment variables in the root `.env`:

```text
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=qwen3.6:35b
SDXL_BASE_MODEL=stabilityai/stable-diffusion-xl-base-1.0
SDXL_LORA_MODEL=
MODEL_SEARCH_DIRS=/models:models
LORA_SEARCH_DIRS=/loras:loras
OUTPUT_DIR=outputs
```

Use local model paths for offline runs, or Hugging Face model IDs if the machine has access to the model cache or network.
