# PixelForge Workflow Log

## Phase 1: Ideation And Proposal

Prompt summary:

> Evaluate whether “PixelForge: text-driven pixel-art game asset generator” fits the Deep Generative Models final assignment.

Agent output:

- Confirmed the topic fits because it combines LLM prompt/spec generation with diffusion-based image generation.
- Recommended a concrete pipeline: user text -> LLM asset spec -> SDXL prompt -> diffusion image -> pixel-art post-processing -> interactive app.

Decision:

- Project name: PixelForge.
- Product target: indie-game asset prototyping.
- Core technologies: Ollama `qwen3.6:35b`, SDXL, optional LoRA, Flask, Next.js.

## Phase 2: Architecture And Task Breakdown

Prompt summary:

> Use a frontend/backend architecture. Frontend: Next.js with pnpm. Backend: Flask with uv. Use the current RTX 5070 Ti environment, Ollama in tmux, SDXL, manual base model and LoRA switching, and LLM `qwen3.6:35b`.

Architecture selected:

```text
Next.js workbench
  -> Flask API
  -> Ollama qwen3.6:35b for JSON asset planning
  -> diffusers SDXL pipeline with optional LoRA
  -> Pillow post-processing
  -> PNG output files
```

Task breakdown:

- Replace template backend assumptions with Flask.
- Implement `/api/health/`, `/api/runtime/`, `/api/generate/`, `/api/unload/`, and `/outputs/<filename>`.
- Implement Ollama prompt-to-spec fallback logic.
- Implement lazy SDXL pipeline loading and model/LoRA cache invalidation.
- Implement sprite resizing, palette quantization, optional background removal, and preview export.
- Build a Next.js UI with prompt controls, model controls, runtime status, preview, prompt/spec display, and downloads.
- Add root README, environment sample, workflow log, and Docker Compose wiring.

## Phase 3: Code Generation And Implementation

Key implementation prompts:

> Build the Flask backend using uv and expose generation endpoints.

Agent actions:

- Added `backend/pixelforge/config.py` for environment-driven settings.
- Added `backend/pixelforge/llm.py` for Ollama `qwen3.6:35b` JSON spec generation and deterministic fallback.
- Added `backend/pixelforge/sdxl.py` for SDXL pipeline loading, LoRA loading, GPU runtime status, mock generation, and unload support.
- Added `backend/pixelforge/postprocess.py` for sprite cleanup.
- Added `backend/pixelforge/routes.py` and `backend/app.py` for Flask routes.

Technical issue resolved:

- The backend can run smoke tests without downloading SDXL by setting `PIXELFORGE_MOCK=1` or sending `"mock": true`.

Correction:

> The user clarified that files should be edited at repo root, not under `Fullend-Template/`.

Agent action:

- Moved the active implementation to root-level `backend/`, `frontend/`, and root Compose/docs. Root files are the authoritative project.

## Phase 4: Interface Packaging And Documentation

Prompt summary:

> Complete the app and assignment deliverables.

Agent actions:

- Replaced the starter Next.js page with `PixelForgeWorkbench`.
- Added controls for brief, asset type, camera, palette, SDXL base model, LoRA path, LoRA scale, dimensions, steps, guidance, sprite size, palette size, seed, LLM toggle, alpha toggle, and mock mode.
- Added result preview, downloads, prompt display, LLM spec display, API health, runtime refresh, and SDXL unload action.
- Added `README.md`, `.env.example`, `.gitignore`, and this workflow log.

## Tooling Used

- Codex CLI / IDE agent
- `apply_patch` for source edits
- `rg`, `sed`, `ls`, and `git status` for inspection
- Next.js, pnpm, Flask, uv, Ollama, diffusers, PyTorch, Pillow

## Validation Performed

- Backend unit tests: `uv --cache-dir /tmp/uv-cache run pytest` -> 2 passed.
- Frontend type check: `./node_modules/.bin/tsc --noEmit` -> passed.
- Frontend lint: `./node_modules/.bin/eslint .` -> passed.
- Next.js production build: `./node_modules/.bin/next build` -> passed.
- GPU visibility: PyTorch `2.12.1+cu130`, diffusers `0.38.0`, CUDA `True`, device `NVIDIA GeForce RTX 5070 Ti`.
- Ollama runtime: `tmux ollama` session exists, `qwen3.6:35b` is installed, and a chat smoke test returned successfully.
- Runtime health check: Flask backend restarted without `PIXELFORGE_MOCK`; `/api/health/` reports `mock_generation: false`, CUDA `true`, and `NVIDIA GeForce RTX 5070 Ti`.
- API smoke test: `POST /api/generate/` with `"mock": true` produced PNG render, sprite, and preview outputs.
- SDXL pipeline smoke test: `POST /api/generate/` with `"mock": false` and `hf-internal-testing/tiny-stable-diffusion-xl-pipe` loaded the SDXL pipeline on CUDA and produced PNG render, sprite, and preview outputs.

## Remaining Demonstration Step

For final submission, capture either:

- A screen recording of the UI at `http://localhost:3001` generating an asset with SDXL, or
- A screenshot showing the generated preview, prompt/spec, and downloaded sprite.
