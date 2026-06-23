# PixelForge Agent 協作紀錄

本文件記錄 PixelForge 專題從發想、架構設計、程式碼生成、除錯到介面封裝的 Agentic Workflow。保留關鍵 prompt、工具、技術決策與除錯紀錄，作為「深度生成模型」作業的開發過程佐證。

## 階段一：發想與企劃

關鍵 Prompt 摘要：

> 評估「PixelForge：文字驅動的像素風遊戲素材生成器」是否適合作為深度生成模型期末專題。

Agent 回應重點：

- 確認題目符合要求，因為它結合 LLM prompt/spec 生成與 diffusion image generation。
- 建議具體生成流程：使用者文字需求 -> LLM 素材規格 -> SDXL prompt -> diffusion 影像 -> 像素風後處理 -> 互動式 App。

最終決策：

- 專題名稱：PixelForge。
- 產品目標：提供 indie game asset prototyping 的文字到素材工作流。
- 核心技術：Ollama `qwen3.6:35b`、SDXL、可選 LoRA、Flask、Next.js。

## 階段二：架構設計與任務拆解

關鍵 Prompt 摘要：

> 使用前後端架構。前端使用 Next.js 與 pnpm，後端使用 Flask 與 uv。使用目前環境的 RTX 5070 Ti，Ollama 開在 tmux ollama 中；模型使用 SDXL，base model 和 LoRA 可手動更換，LLM 使用 `qwen3.6:35b`。

選定架構：

```text
Next.js 工作台
  -> Flask API
  -> Ollama qwen3.6:35b 產生 JSON 素材規格
  -> diffusers SDXL pipeline，可套用 LoRA
  -> Pillow 像素風後處理
  -> PNG render / sprite / preview 輸出
```

任務拆解：

- 將樣板專案假設改為 Flask 後端。
- 實作 `/api/health/`、`/api/runtime/`、`/api/generate/`、`/api/unload/` 與 `/outputs/<filename>`。
- 實作 Ollama prompt-to-spec 流程，並加入 fallback spec，避免 LLM 暫時不可用時整個 App 壞掉。
- 實作 lazy SDXL pipeline loading、模型與 LoRA 切換時的 cache invalidation。
- 實作 sprite resize、palette quantization、可選背景透明化與 preview export。
- 建立 Next.js UI，包含 prompt controls、模型控制、runtime status、預覽、prompt/spec 顯示與下載。
- 補上 root `README.md`、`.env.example`、`.gitignore`、`WORKFLOW_LOG.md` 與 Docker Compose 設定。

## 階段三：程式碼生成與實作

關鍵 Prompt 摘要：

> Build the Flask backend using uv and expose generation endpoints.

Agent 實作內容：

- 新增 `backend/pixelforge/config.py`：集中管理環境變數與路徑設定。
- 新增 `backend/pixelforge/llm.py`：呼叫 Ollama `qwen3.6:35b` 產生 JSON 素材規格，並提供 deterministic fallback。
- 新增 `backend/pixelforge/sdxl.py`：載入 SDXL pipeline、套用 LoRA、回報 GPU runtime status、支援 mock generation 與 unload。
- 新增 `backend/pixelforge/postprocess.py`：處理 sprite cleanup、palette quantization 與輸出檔案。
- 新增 `backend/pixelforge/routes.py` 與 `backend/app.py`：提供 Flask routes。

技術問題與解法：

- 後端可透過 `PIXELFORGE_MOCK=1` 或 request payload 的 `"mock": true` 做 smoke test，不需要每次都下載或載入 SDXL。
- 基礎模型若是單一 `.safetensors` 檔案，改用 `StableDiffusionXLPipeline.from_single_file(...)` 載入。
- LoRA 若是單一 `.safetensors` 檔案，改成用 `pipe.load_lora_weights(parent_dir, weight_name=file_name)` 載入。

## 階段四：介面封裝與文件

關鍵 Prompt 摘要：

> Complete the app and assignment deliverables.

Agent 實作內容：

- 將 starter Next.js page 改為 `PixelForgeWorkbench`。
- 加入素材描述、素材類型、視角、配色、SDXL base model、LoRA、LoRA 強度、尺寸、步數、guidance、sprite size、palette size、seed、LLM toggle、透明背景 toggle 與 mock mode。
- 加入結果預覽、PNG 下載、prompt 顯示、LLM spec 顯示、API health、runtime refresh 與 SDXL unload。
- 將前端介面改成繁體中文。
- 將 base model 與 LoRA 欄位從手動輸入改成下拉式選單，只顯示目前 `models/` 與 `loras/` 內存在的候選檔案。

## 除錯與修正紀錄

### pnpm Docker Build 失敗

問題：

```text
RUN pnpm install --frozen-lockfile
[ERR_PNPM_IGNORED_BUILDS] Ignored build scripts: msw, sharp, unrs-resolver
```

解法：

- 在 `frontend/pnpm-workspace.yaml` 設定 `allowBuilds`，允許 `msw`、`sharp`、`unrs-resolver` 執行必要 build scripts。
- 固定 `packageManager` 為 `pnpm@11.8.0`。
- 驗證 `docker compose build frontend` 成功。

### Docker CDI GPU Vendor 錯誤

問題：

```text
Error response from daemon: failed to discover GPU vendor from CDI: no known GPU vendor found
```

原因：

- 預設 `docker-compose.yml` 使用 `gpus: all`，但 Docker daemon 沒有正確設定 NVIDIA CDI / NVIDIA Container Toolkit 時，backend container 會無法啟動。

解法：

- 此專題的真實 SDXL pipeline 需要 GPU，因此保留 `gpus: all`。
- 在目標機器安裝或修正 NVIDIA Container Toolkit / Docker GPU runtime 後，再啟動 Compose。
- 若只是檢查 API 與前端流程，可暫時設定 `PIXELFORGE_MOCK=1` 做 smoke test。

```bash
docker compose up --build -d
```

### Select 沒有顯示模型與 LoRA

問題：

- `/api/runtime/` 後端有回傳模型候選，但前端 Select 沒顯示。

原因：

- 前端原本使用 `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000`。若使用 VS Code port forwarding、遠端 IP 或非同機瀏覽器，瀏覽器中的 `localhost:8000` 可能指向錯誤位置。

解法：

- 將前端 API base 改成同源 `/backend-api`。
- 新增 Next.js route handler：`frontend/src/app/backend-api/[...path]/route.ts`。
- route handler 會將 `/backend-api/*` 代理到 container 內部的 `INTERNAL_API_BASE_URL=http://backend:8000`。
- 更新 `.env`、`.env.example`、`docker-compose.yml` 與 `docker-compose.prod.yml`。
- 驗證 `http://127.0.0.1:3001/backend-api/api/runtime` 可回傳：
  - `/models/waiIllustriousSDXL_v170.safetensors`
  - `/loras/pixel-art-xl-v1.1.safetensors`

### 前端代理 POST 失敗

問題：

- `GET /backend-api/api/runtime` 正常，但 `POST /backend-api/api/generate` 一開始回 500。
- Next.js dev log 顯示 `Cannot perform ArrayBuffer.prototype.slice on a detached ArrayBuffer`。

原因：

- Flask route 使用 `/api/generate/`，前端 proxy 送到 `/api/generate` 時會觸發 308 redirect。
- redirect 搭配 `request.arrayBuffer()` 轉送 body 時，在 Next.js runtime 內造成 detached ArrayBuffer。

解法：

- `frontend/src/app/backend-api/[...path]/route.ts` 代理到 Flask `/api/*` 時自動補上尾端斜線。
- 將 POST body 改成 `await request.text()` 後轉送，避免 ArrayBuffer detached。

### SDXL 單檔模型與 LoRA 載入問題

問題：

- 使用 `/models/waiIllustriousSDXL_v170.safetensors` 這類單一 `.safetensors` base model 時，diffusers 載入失敗。
- 套用 LoRA 時曾出現 `PEFT backend is required for this method.`。

解法：

- base model 若是本機單檔，改用 `StableDiffusionXLPipeline.from_single_file(...)`。
- LoRA 若是本機單檔，改用 `pipe.load_lora_weights(parent_dir, weight_name=file_name)`。
- 將 `transformers` 鎖定為 `>=4.50.0,<5`，避免 transformers 5 與 diffusers single-file SDXL loader 不相容。
- 在 backend `sdxl` extra 加入 `peft>=0.17.0`，並重建 backend container。

### Ollama 與 SDXL 共用 GPU 造成 OOM

問題：

- 使用 LLM 後再跑 SDXL 時，CUDA 回報 out of memory。
- `nvidia-smi` 顯示 Ollama `qwen3.6:35b` 佔用約 15GB VRAM，SDXL 幾乎沒有可用顯存。

解法：

- 新增 `OLLAMA_KEEP_ALIVE=0s`，並在 Ollama `/api/chat` payload 中帶入 `keep_alive`。
- LLM 產生素材規格後會立即釋放模型，讓 SDXL + LoRA 可以載入。
- 前端預設改為較穩定的展示參數：512x512、8 steps、guidance 5、LLM 預設關閉；仍可手動開啟 LLM。

## 使用工具

- Codex CLI / IDE Agent
- `apply_patch`：修改 source code 與文件
- `rg`、`sed`、`git status`、`nvidia-smi`：檢查檔案、服務狀態與 GPU 顯存
- `docker compose`：建置與啟動前後端服務
- `curl`：驗證 API、前端代理與輸出檔案
- Next.js、pnpm、Flask、uv、Ollama、diffusers、PyTorch、Pillow

## 驗證紀錄

- Backend unit tests：`uv --cache-dir /tmp/uv-cache run pytest` -> 2 passed。
- Frontend type check：`./node_modules/.bin/tsc --noEmit` -> passed。
- Frontend lint：`./node_modules/.bin/eslint .` -> passed。
- GPU visibility：PyTorch、diffusers、CUDA `True`、device `NVIDIA GeForce RTX 5070 Ti`。
- Runtime health check：`/api/health/` 回報 `status: ok`、CUDA `true` 與 `NVIDIA GeForce RTX 5070 Ti`。
- Runtime candidate list：`/api/runtime/` 與 `/backend-api/api/runtime` 皆能回傳目前檔案存在的 base model 與 LoRA。
- Select SSR 驗證：`http://127.0.0.1:3001` 初始 HTML 已包含 `waiIllustriousSDXL_v170.safetensors` 與 `pixel-art-xl-v1.1.safetensors` 的 `<select>` option。
- 真實 SDXL + LoRA pipeline：透過 `POST http://127.0.0.1:3001/backend-api/api/generate`，使用 `/models/waiIllustriousSDXL_v170.safetensors`、`/loras/pixel-art-xl-v1.1.safetensors`、512x512、8 steps、`mock: false` 成功輸出：
  - `outputs/8cad66fd2ab3_render.png`
  - `outputs/8cad66fd2ab3_sprite.png`
  - `outputs/8cad66fd2ab3_preview.png`
- 輸出檔案驗證：`http://127.0.0.1:3001/backend-api/outputs/8cad66fd2ab3_preview.png` 回 `HTTP/1.1 200 OK`。

## 剩餘展示步驟

正式繳交前，請擷取以下其中一種展示素材：

- 錄製 `http://localhost:3001` 操作 UI 並生成素材的流程。
- 截圖顯示生成預覽、prompt/spec、模型下拉選單與下載按鈕。
- 匯出的 PNG 或操作錄影請依作業格式命名為 `<StudentID>_HW7.<ext>`。
