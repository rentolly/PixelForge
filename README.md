# PixelForge

PixelForge 是一個文字驅動的像素風遊戲素材生成器。系統會先用 Ollama `qwen3.6:35b` 將簡短的素材需求整理成結構化生成規格，再由 Flask 後端呼叫 SDXL 進行影像生成，最後透過 Pillow 做像素化後處理並輸出 PNG 素材。

## 功能特色

- 將自然語言素材描述轉成 LLM 結構化生成規格
- 使用 SDXL text-to-image pipeline 生成遊戲素材
- 可在介面從 `models/` 目前存在的檔案中切換 SDXL base model
- 可在介面從 `loras/` 目前存在的檔案中切換 LoRA，並調整 LoRA 強度
- 像素風後處理：置中裁切、nearest-neighbor 縮放、調色盤量化、可選角落色透明化
- Next.js 工作台：素材描述、模型控制、執行環境狀態、預覽、prompt/spec 檢視與 PNG 下載
- 模擬模式：不載入 diffusion 模型也能驗證 UI 與 API 流程

## 系統架構

```text
frontend/ Next.js + pnpm
  -> POST /api/generate/
backend/ Flask + uv
  -> Ollama qwen3.6:35b 產生素材規格與 SDXL prompt
  -> diffusers StableDiffusionXLPipeline on CUDA
  -> Pillow 像素素材後處理與 PNG 輸出
outputs/ 生成的 render、sprite、preview 檔案
models/ 可放本機 SDXL 模型目錄
loras/ 可放本機 LoRA 檔案或目錄
```

## 環境需求

- NVIDIA GPU、可用的顯示卡驅動，以及支援 CUDA 的 PyTorch。本專案目標環境為 RTX 5070 Ti。
- Ollama 已在既有 `tmux ollama` session 中執行。
- Ollama 模型：`qwen3.6:35b`。
- SDXL base model 請放在 `models/`，前端下拉選單只會顯示目前掃描到的本機模型檔案或目錄。
- LoRA 請放在 `loras/`，前端下拉選單只會顯示目前掃描到的本機 LoRA 檔案或目錄。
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
ollama run qwen3.6:35b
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

## 模型與 LoRA 切換

前端介面提供下列欄位：

- `基礎模型`：下拉式選單，只列出 `models/` 中目前存在的模型檔案或目錄
- `LoRA`：下拉式選單，只列出 `loras/` 中目前存在的 LoRA 檔案或目錄
- `LoRA 強度`：控制 `fuse_lora` 的 runtime strength

當 base model 或 LoRA 欄位變更時，後端會在下一次生成前卸載舊的 SDXL pipeline，並載入新的模型組合。

## API

```text
GET  /api/health/
GET  /api/runtime/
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
  "palette": "ember orange, brass gold, teal shadow, bone white, deep ink",
  "base_model": "stabilityai/stable-diffusion-xl-base-1.0",
  "lora_model": "",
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

## 繳交說明

- 原始碼：root `backend/`、`frontend/`、`docker-compose.yml`
- 專題說明文件：本 `README.md`
- Agent 協作紀錄：`WORKFLOW_LOG.md`
- 展示素材：錄製 UI 生成或 mock 生成素材的流程，或提供匯出的 PNG / 操作截圖，檔名格式為 `<StudentID>_HW7.<ext>`
