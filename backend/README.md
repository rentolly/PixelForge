# PixelForge 後端

PixelForge 的 Flask 推論 API。後端可請 Ollama `qwen3.5:9b` 將自然語言素材需求轉成結構化生成規格，再使用 SDXL 搭配可選 LoRA 產生影像，最後依照上傳的 hex palette 後處理成像素風 sprite。

## 技術棧

- Flask 3
- uv
- Ollama chat API
- Hugging Face diffusers SDXL pipeline
- 本機 RTX 5070 Ti 上的 PyTorch CUDA
- Pillow 後處理

## API

```text
GET  /api/health/
GET  /api/runtime/
POST /api/generate/
POST /api/upload/
POST /api/unload/
GET  /outputs/<filename>
```

`POST /api/generate/` 接受：

```json
{
  "brief": "32x32 fire mage for a roguelike",
  "asset_type": "character",
  "palette": ["#66382e", "#2d4d26", "#5d804d"],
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

回應會包含 LLM 規格、最終 SDXL prompt、生成檔名，以及 render、sprite、preview 的 URL。
`POST /api/upload/` 使用 multipart form-data，上傳欄位為 `kind` 與 `file`；`kind` 可為 `palette`、`base_model` 或 `lora`。

## 本機開發

```bash
cd backend
uv sync
uv run flask --app app run --debug --host 0.0.0.0 --port 8000
```

若要進行 SDXL 真實生成，請安裝 diffusion runtime：

```bash
uv sync --extra sdxl
```

若只想快速做 API smoke test，不載入 SDXL：

```bash
PIXELFORGE_MOCK=1 uv run pytest
```

## 模型設定

前端每次請求都可以覆寫 `base_model` 與 `lora_model`。預設值由 root `.env` 控制：

```text
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=qwen3.5:9b
OLLAMA_KEEP_ALIVE=0s
SDXL_BASE_MODEL=stabilityai/stable-diffusion-xl-base-1.0
SDXL_LORA_MODEL=
MODEL_SEARCH_DIRS=/models:models
LORA_SEARCH_DIRS=/loras:loras
OUTPUT_DIR=outputs
```

離線執行可使用本機模型路徑；若機器已有 Hugging Face 快取或可連網，也可以使用 Hugging Face model ID。
當 Ollama 與 SDXL 共用同一張 GPU 時，建議設定 `OLLAMA_KEEP_ALIVE=0s`，讓 LLM 完成 prompt planning 後不要持續佔用 VRAM。
