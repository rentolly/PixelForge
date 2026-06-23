# PixelForge

PixelForge 是一個文字驅動的像素風遊戲素材生成器。系統可先用 Ollama `qwen3.5:9b` 將簡短的素材需求整理成結構化生成規格，再由 Flask 後端呼叫 SDXL 進行影像生成，最後透過 Pillow 依照上傳的 hex color palette 做像素化後處理並輸出 PNG 素材。

## 功能特色

- 將自然語言素材描述轉成 LLM 結構化生成規格
- 使用 SDXL text-to-image pipeline 生成遊戲素材
- 可在介面直接上傳或切換 `models/` 中的 SDXL base model
- 可在介面直接上傳或切換 `loras/` 中的 LoRA，並調整 LoRA 強度
- 可上傳 `.hex` palette 檔，介面會顯示色票，後處理會把 sprite 量化到指定色票
- 像素風後處理：置中裁切、nearest-neighbor 縮放、固定 palette 量化、可選角落色透明化
- Next.js 工作台：素材描述、模型控制、執行環境狀態、預覽、prompt/spec 檢視與 PNG 下載
- 模擬模式：不載入 diffusion 模型也能驗證 UI 與 API 流程

## 展示素材

![PixelForge 操作畫面](assets/showcase.png)

### Demo-1：一般使用流程

https://github.com/user-attachments/assets/347456c6-2a98-4fbf-a396-148a6b423dcb


### Demo-2：修改 Palette 後重新生成

https://github.com/user-attachments/assets/9bd92362-d581-462f-93d2-90bf7ddc13e5

## 系統架構

```text
frontend/ Next.js + pnpm
  -> POST /api/generate/
backend/ Flask + uv
  -> Ollama qwen3.5:9b 產生素材規格與 SDXL prompt
  -> diffusers StableDiffusionXLPipeline on CUDA
  -> Pillow 像素素材後處理與 PNG 輸出
outputs/ 生成的 render、sprite、preview 檔案
models/ 可放本機 SDXL 模型目錄
loras/ 可放本機 LoRA 檔案或目錄
```

## 環境需求

- NVIDIA GPU、可用的顯示卡驅動，以及支援 CUDA 的 PyTorch。本專案目標環境為 RTX 5070 Ti。
- Ollama 已在既有 `tmux ollama` session 中執行。
- Ollama 模型：`qwen3.5:9b`。
- SDXL base model 可從介面上傳，或手動放在 `models/`；前端下拉選單只會顯示目前掃描到的本機模型檔案或目錄。
- LoRA 可從介面上傳，或手動放在 `loras/`；前端下拉選單只會顯示目前掃描到的本機 LoRA 檔案或目錄。
- Node 22+ 與 pnpm、Python 3.12+ 與 uv，或使用 Docker Compose 搭配 NVIDIA Container Toolkit。

## 快速開始

建立環境變數檔案：

```bash
cp .env.example .env
```

若使用本機後端執行，請將 `.env` 中的 `OLLAMA_BASE_URL` 改為：

```text
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_KEEP_ALIVE=0s
OUTPUT_DIR=outputs
```

`OLLAMA_KEEP_ALIVE=0s` 會讓 LLM 產生素材規格後立即釋放 GPU，避免本機 Ollama 與 SDXL 同時佔用顯存。

如果 Ollama 尚未啟動，先進入既有 session 並載入模型：

```bash
tmux attach -t ollama
ollama run qwen3.5:9b
```

安裝後端依賴。若要進行真實 SDXL 生成，請安裝 `sdxl` extra：

```bash
cd backend
uv sync --extra sdxl
```

若只需要 mock smoke test，較小的安裝即可：

```bash
uv sync
PIXELFORGE_MOCK=1 uv run pytest
```

啟動後端：

```bash
uv run flask --app app run --debug --host 0.0.0.0 --port 8000
```

啟動前端：

```bash
cd frontend
pnpm install
pnpm dev
```

開啟前端：

```text
http://localhost:3001
```

## Docker Compose

```bash
cp .env.example .env
docker compose up --build
```

Compose 掛載目錄：

- `./models` -> `/models`
- `./loras` -> `/loras`
- `./outputs` -> `/app/outputs`

後端使用 `gpus: all`，並透過 `host.docker.internal:11434` 連到主機上的 Ollama。

## Palette、模型與 LoRA

前端介面提供下列欄位：

- `Palette`：預設載入 `faded-nature-13.hex` 的 13 色，可上傳 `.hex` 或 `.txt` 色票檔
- `基礎模型`：下拉式選單，只列出 `models/` 中目前存在的模型檔案或目錄，也可直接上傳 `.safetensors`、`.ckpt`、`.pt`
- `LoRA`：下拉式選單，只列出 `loras/` 中目前存在的 LoRA 檔案或目錄，也可直接上傳 `.safetensors`、`.ckpt`、`.pt`
- `LoRA 強度`：控制 `fuse_lora` 的 runtime strength

當 base model 或 LoRA 欄位變更時，後端會在下一次生成前卸載舊的 SDXL pipeline，並載入新的模型組合。
上傳的 palette 不會只被當成文字 prompt，而會在 sprite 後處理階段作為固定色票量化目標。

## API

```text
GET  /api/health/
GET  /api/runtime/
POST /api/upload/
POST /api/generate/
POST /api/unload/
GET  /outputs/<filename>
```

生成請求範例：

```json
{
  "brief": "32x32 fire mage for a roguelike, idle pose",
  "asset_type": "character",
  "camera": "three-quarter",
  "palette": ["#66382e", "#2d4d26", "#5d804d", "#b3955a", "#995c3d"],
  "base_model": "stabilityai/stable-diffusion-xl-base-1.0",
  "lora_model": "",
  "lora_scale": 0.8,
  "width": 768,
  "height": 768,
  "steps": 8,
  "guidance_scale": 5,
  "sprite_size": 64,
  "palette_colors": 32,
  "transparent_background": true,
  "use_llm": true,
  "mock": false
}
```

## 驗證方式

後端檢查：

```bash
cd backend
PIXELFORGE_MOCK=1 uv run pytest
uv run python -c "import torch, diffusers; print(torch.cuda.is_available(), torch.cuda.get_device_name(0))"
```

前端檢查：

```bash
cd frontend
pnpm lint
pnpm type-check
```
