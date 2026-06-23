const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? '/backend-api';

function buildApiUrl(path: string) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const baseUrl = API_BASE_URL.replace(/\/$/, '');
  const proxiedPath = baseUrl === '/backend-api'
    ? normalizedPath.replace(/\/$/, '')
    : normalizedPath;
  return `${baseUrl}${proxiedPath}`;
}

export type RuntimeStatus = {
  cuda: boolean;
  device: string;
  gpu_name: string | null;
  loaded_base_model: string | null;
  loaded_lora_model: string | null;
  default_base_model: string;
  default_lora_model: string;
  mock_generation: boolean;
  ollama_base_url: string;
  ollama_model: string;
  base_model_candidates: string[];
  lora_candidates: string[];
};

export type GeneratePayload = {
  brief: string;
  asset_type: string;
  camera: string;
  palette: string[];
  base_model: string;
  lora_model: string;
  lora_scale: number;
  width: number;
  height: number;
  steps: number;
  guidance_scale: number;
  sprite_size: number;
  palette_colors: number;
  seed: string;
  transparent_background: boolean;
  use_llm: boolean;
  mock: boolean;
};

export type GenerateResult = {
  id: string;
  seed: number;
  spec: Record<string, unknown>;
  prompt: string;
  negative_prompt: string;
  mock: boolean;
  render_url: string;
  sprite_url: string;
  preview_url: string;
  llm_source: string;
  runtime: Partial<RuntimeStatus>;
};

export type UploadKind = 'palette' | 'base_model' | 'lora';

export type UploadResult = {
  kind: UploadKind;
  filename: string;
  path: string;
  colors?: string[];
  runtime?: RuntimeStatus;
};

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(buildApiUrl(path), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const body = await response.json();
  if (!response.ok) {
    throw new Error(body.error ?? `請求失敗：${response.status}`);
  }

  return body as T;
}

async function requestForm<T>(path: string, body: FormData): Promise<T> {
  const response = await fetch(buildApiUrl(path), {
    method: 'POST',
    body,
  });

  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error ?? `請求失敗：${response.status}`);
  }

  return payload as T;
}

function fetchRuntime() {
  return requestJson<RuntimeStatus>('/api/runtime/', { cache: 'no-store' });
}

function generateAsset(payload: GeneratePayload) {
  return requestJson<GenerateResult>('/api/generate/', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      seed: payload.seed.trim() ? payload.seed : null,
      lora_model: payload.lora_model.trim(),
      base_model: payload.base_model.trim(),
    }),
  });
}

function unloadModels() {
  return requestJson<{ status: string; runtime: Partial<RuntimeStatus> }>(
    '/api/unload/',
    { method: 'POST', body: '{}' }
  );
}

function uploadFile(kind: UploadKind, file: File) {
  const body = new FormData();
  body.set('kind', kind);
  body.set('file', file);
  return requestForm<UploadResult>('/api/upload/', body);
}

export {
  API_BASE_URL,
  buildApiUrl,
  fetchRuntime,
  generateAsset,
  unloadModels,
  uploadFile,
};
