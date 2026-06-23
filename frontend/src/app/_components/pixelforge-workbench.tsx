'use client';

import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import NextImage from 'next/image';
import {
  CpuIcon,
  DownloadIcon,
  FileUpIcon,
  ImageIcon,
  Loader2Icon,
  MemoryStickIcon,
  PaletteIcon,
  PlusIcon,
  PowerIcon,
  RefreshCwIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  WandSparklesIcon,
} from 'lucide-react';
import { HealthCheck } from './health-check';
import {
  API_BASE_URL,
  GeneratePayload,
  GenerateResult,
  RuntimeStatus,
  UploadKind,
  buildApiUrl,
  fetchRuntime,
  generateAsset,
  unloadModels,
  uploadFile,
} from '@/lib/api';

const assetTypes = [
  'character',
  'item',
  'environment',
  'icon',
  'tileset',
  'ui',
];
const cameraModes = ['front', 'side', 'three-quarter', 'top-down', 'isometric'];
const assetTypeLabels: Record<string, string> = {
  character: '角色',
  item: '道具',
  environment: '場景',
  icon: '圖示',
  tileset: '地圖圖塊',
  ui: '介面素材',
};
const cameraModeLabels: Record<string, string> = {
  front: '正面',
  side: '側面',
  'three-quarter': '四分之三視角',
  'top-down': '俯視',
  isometric: '等角視角',
};

const DEFAULT_PALETTE_NAME = 'FADED NATURE 13';
const DEFAULT_PALETTE = [
  '#66382e',
  '#2d4d26',
  '#5d804d',
  '#b3955a',
  '#995c3d',
  '#992e2e',
  '#383159',
  '#394c73',
  '#4d7f99',
  '#adbdcc',
  '#828499',
  '#5c5766',
  '#19161a',
];

const defaultPayload: GeneratePayload = {
  brief: '32x32 roguelike',
  asset_type: 'character',
  camera: 'three-quarter',
  palette: DEFAULT_PALETTE,
  base_model: '',
  lora_model: '',
  lora_scale: 0.8,
  width: 512,
  height: 512,
  steps: 28,
  guidance_scale: 7,
  sprite_size: 64,
  palette_colors: 32,
  seed: '',
  transparent_background: true,
  use_llm: false,
  mock: false,
};

function payloadWithRuntime(runtime: RuntimeStatus | null): GeneratePayload {
  return {
    ...defaultPayload,
    base_model: runtime?.base_model_candidates[0] ?? '',
    lora_model: runtime?.lora_candidates[0] ?? '',
  };
}

type NumericField =
  | 'lora_scale'
  | 'width'
  | 'height'
  | 'steps'
  | 'guidance_scale'
  | 'sprite_size'
  | 'palette_colors';

function candidateLabel(candidate: string) {
  return candidate.split(/[\\/]/).pop() || candidate;
}

function FieldLabel({
  label,
  children,
}: Readonly<{ label: string; children: React.ReactNode }>) {
  return (
    <label className="grid gap-2 text-xs uppercase tracking-[0.18em] text-[var(--pf-muted)]">
      {label}
      {children}
    </label>
  );
}

function FieldGroup({
  label,
  children,
}: Readonly<{ label: string; children: React.ReactNode }>) {
  return (
    <div className="grid gap-2 text-xs uppercase tracking-[0.18em] text-[var(--pf-muted)]">
      <span>{label}</span>
      {children}
    </div>
  );
}

function ToggleField({
  label,
  checked,
  onChange,
}: Readonly<{
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}>) {
  return (
    <label className="flex min-h-11 items-center justify-between gap-3 border border-[var(--pf-line)] bg-[var(--pf-field)] px-3 text-xs uppercase tracking-[0.16em] text-[var(--pf-muted)]">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 accent-[var(--pf-acid)]"
      />
    </label>
  );
}

function NumberInput({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: Readonly<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}>) {
  return (
    <FieldLabel label={label}>
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step ?? 1}
        onChange={(event) => onChange(Number(event.target.value))}
        className="pf-input"
      />
    </FieldLabel>
  );
}

function ResultDownload({
  href,
  label,
}: Readonly<{ href: string; label: string }>) {
  return (
    <a
      href={buildApiUrl(href)}
      download
      className="pf-button pf-button-secondary"
      title={`下載${label}`}
    >
      <DownloadIcon className="size-4" />
      {label}
    </a>
  );
}

export function PixelForgeWorkbench({
  initialRuntime,
}: Readonly<{ initialRuntime: RuntimeStatus | null }>) {
  const [payload, setPayload] = useState<GeneratePayload>(() =>
    payloadWithRuntime(initialRuntime)
  );
  const [runtime, setRuntime] = useState<RuntimeStatus | null>(initialRuntime);
  const [result, setResult] = useState<GenerateResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [paletteName, setPaletteName] = useState(DEFAULT_PALETTE_NAME);
  const [uploadingKind, setUploadingKind] = useState<UploadKind | null>(null);
  const baseModelCandidates = runtime?.base_model_candidates ?? [];
  const loraCandidates = runtime?.lora_candidates ?? [];
  const hasBaseModelCandidates = baseModelCandidates.length > 0;
  const hasLoraCandidates = loraCandidates.length > 0;
  const canGenerate = payload.mock || Boolean(payload.base_model);

  const setField = <K extends keyof GeneratePayload>(
    key: K,
    value: GeneratePayload[K]
  ) => {
    setPayload((current) => ({ ...current, [key]: value }));
  };

  const setNumberField = (key: NumericField, value: number) => {
    setPayload((current) => ({
      ...current,
      [key]: Number.isFinite(value) ? value : 0,
    }));
  };

  const handlePaletteUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    setUploadingKind('palette');
    setError(null);
    try {
      const upload = await uploadFile('palette', file);
      if (!upload.colors?.length) {
        throw new Error('Palette 檔案沒有可用色碼');
      }
      setPaletteName(upload.filename.replace(/\.[^.]+$/, '').toUpperCase());
      setField('palette', upload.colors);
      setNumberField('palette_colors', upload.colors.length);
    } catch (nextError) {
      setError(
        nextError instanceof Error ? nextError.message : 'Palette 上傳失敗'
      );
    } finally {
      setUploadingKind(null);
    }
  };

  const handleModelUpload = async (
    kind: Extract<UploadKind, 'base_model' | 'lora'>,
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    setUploadingKind(kind);
    setError(null);
    try {
      const upload = await uploadFile(kind, file);
      if (upload.runtime) {
        setRuntime(upload.runtime);
      }
      if (kind === 'base_model') {
        setField('base_model', upload.path);
      } else {
        setField('lora_model', upload.path);
      }
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : '模型上傳失敗');
    } finally {
      setUploadingKind(null);
    }
  };

  const refreshRuntime = async () => {
    setIsRefreshing(true);
    setError(null);
    try {
      const nextRuntime = await fetchRuntime();
      const nextBaseCandidates = nextRuntime.base_model_candidates;
      const nextLoraCandidates = nextRuntime.lora_candidates;
      setRuntime(nextRuntime);
      setPayload((current) => ({
        ...current,
        base_model: nextBaseCandidates.includes(current.base_model)
          ? current.base_model
          : (nextBaseCandidates[0] ?? ''),
        lora_model: nextLoraCandidates.includes(current.lora_model)
          ? current.lora_model
          : (nextLoraCandidates[0] ?? ''),
      }));
    } catch (nextError) {
      setError(
        nextError instanceof Error ? nextError.message : '執行環境更新失敗'
      );
    } finally {
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    if (!initialRuntime) {
      void refreshRuntime();
    }
  }, [initialRuntime]);

  const handleGenerate = async () => {
    if (isGenerating || !canGenerate) {
      return;
    }

    setIsGenerating(true);
    setError(null);

    try {
      const nextResult = await generateAsset(payload);
      setResult(nextResult);
      if (nextResult.runtime) {
        setRuntime((current) => ({
          ...(current ?? ({} as RuntimeStatus)),
          ...nextResult.runtime,
        }));
      }
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : '生成失敗');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void handleGenerate();
  };

  const handleUnload = async () => {
    setError(null);
    try {
      const response = await unloadModels();
      setRuntime((current) => ({
        ...(current ?? ({} as RuntimeStatus)),
        ...response.runtime,
      }));
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : '卸載模型失敗');
    }
  };

  return (
    <main className="min-h-svh overflow-hidden bg-[var(--pf-ink)] text-[var(--pf-paper)]">
      <div className="pf-grid-bg min-h-svh px-4 py-4 sm:px-6 lg:px-8">
        <div className="mx-auto flex w-full max-w-[1500px] flex-col gap-4">
          <header className="grid gap-4 border border-[var(--pf-line)] bg-[var(--pf-panel)] p-4 shadow-[8px_8px_0_var(--pf-shadow)] lg:grid-cols-[1fr_auto] lg:items-end">
            <div className="grid gap-3">
              <p className="text-xs uppercase tracking-[0.34em] text-[var(--pf-acid)]">
                PixelForge
              </p>
              <div className="flex flex-wrap items-end gap-3">
                <h1 className="text-4xl font-black uppercase leading-none tracking-normal text-[var(--pf-paper)] sm:text-6xl">
                  像素素材鍛造台
                </h1>
                <span className="border border-[var(--pf-line)] bg-[var(--pf-warn)] px-2 py-1 text-xs font-black uppercase tracking-[0.18em] text-[var(--pf-ink)]">
                  SDXL
                </span>
              </div>
              <p className="max-w-4xl text-sm leading-6 text-[var(--pf-muted)]">
                透過 LLM 輔助的 SDXL
                生成引擎，快速打造適用於遊戲開發的像素風素材。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <HealthCheck />
              <button
                type="button"
                onClick={refreshRuntime}
                className="pf-icon-button"
                title="重新整理執行環境"
                aria-label="重新整理執行環境"
              >
                <RefreshCwIcon
                  className={isRefreshing ? 'size-4 animate-spin' : 'size-4'}
                />
              </button>
              <button
                type="button"
                onClick={handleUnload}
                className="pf-icon-button"
                title="卸載 SDXL pipeline"
                aria-label="卸載 SDXL pipeline"
              >
                <PowerIcon className="size-4" />
              </button>
            </div>
          </header>

          <form
            onSubmit={handleSubmit}
            className="grid gap-4 xl:grid-cols-[minmax(360px,0.9fr)_minmax(420px,1.1fr)_minmax(360px,0.9fr)]"
          >
            <section className="pf-panel">
              <div className="pf-panel-title">
                <WandSparklesIcon className="size-5 text-[var(--pf-acid)]" />
                生成需求
              </div>
              <FieldLabel label="素材描述">
                <textarea
                  value={payload.brief}
                  onChange={(event) => setField('brief', event.target.value)}
                  className="pf-input min-h-40 resize-y leading-6"
                />
              </FieldLabel>
              <div className="grid gap-3 sm:grid-cols-2">
                <FieldLabel label="素材類型">
                  <select
                    value={payload.asset_type}
                    onChange={(event) =>
                      setField('asset_type', event.target.value)
                    }
                    className="pf-input"
                  >
                    {assetTypes.map((type) => (
                      <option key={type} value={type}>
                        {assetTypeLabels[type] ?? type}
                      </option>
                    ))}
                  </select>
                </FieldLabel>
                <FieldLabel label="視角">
                  <select
                    value={payload.camera}
                    onChange={(event) => setField('camera', event.target.value)}
                    className="pf-input"
                  >
                    {cameraModes.map((mode) => (
                      <option key={mode} value={mode}>
                        {cameraModeLabels[mode] ?? mode}
                      </option>
                    ))}
                  </select>
                </FieldLabel>
              </div>
              <div className="grid gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <PaletteIcon className="size-5 text-[var(--pf-warn)]" />
                    <div>
                      <div className="text-sm font-black uppercase tracking-[0.18em] text-[var(--pf-paper)]">
                        {paletteName}
                      </div>
                      <div className="text-xs uppercase tracking-[0.16em] text-[var(--pf-muted)]">
                        {payload.palette.length} colors
                      </div>
                    </div>
                  </div>
                  <label className="pf-button pf-button-secondary cursor-pointer">
                    {uploadingKind === 'palette' ? (
                      <Loader2Icon className="size-4 animate-spin" />
                    ) : (
                      <FileUpIcon className="size-4" />
                    )}
                    上傳 .hex
                    <input
                      type="file"
                      accept=".hex,.txt"
                      className="sr-only"
                      disabled={uploadingKind !== null}
                      onChange={handlePaletteUpload}
                    />
                  </label>
                </div>
                <div className="pf-palette-card">
                  <div
                    className="pf-palette-strip"
                    style={{
                      gridTemplateColumns: `repeat(${payload.palette.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {payload.palette.map((color) => (
                      <div
                        key={color}
                        className="min-h-12"
                        style={{ backgroundColor: color }}
                        title={color}
                      />
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {payload.palette.map((color) => (
                      <div
                        key={color}
                        className="flex items-center gap-2 text-xs text-[var(--pf-muted)]"
                      >
                        <span
                          className="size-4 border border-[var(--pf-line)]"
                          style={{ backgroundColor: color }}
                        />
                        <span>{color}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <ToggleField
                  label="LLM"
                  checked={payload.use_llm}
                  onChange={(checked) => setField('use_llm', checked)}
                />
                <ToggleField
                  label="透明背景"
                  checked={payload.transparent_background}
                  onChange={(checked) =>
                    setField('transparent_background', checked)
                  }
                />
                <ToggleField
                  label="模擬模式"
                  checked={payload.mock}
                  onChange={(checked) => setField('mock', checked)}
                />
              </div>
            </section>

            <section className="pf-panel">
              <div className="pf-panel-title">
                <ImageIcon className="size-5 text-[var(--pf-cyan)]" />
                輸出預覽
              </div>
              <div className="grid min-h-[430px] place-items-center border border-[var(--pf-line)] bg-[var(--pf-stage)] p-4">
                {result ? (
                  <NextImage
                    src={buildApiUrl(result.preview_url)}
                    alt="生成的像素風素材預覽"
                    width={512}
                    height={512}
                    unoptimized
                    className="max-h-[420px] w-auto max-w-full border border-[var(--pf-line)] bg-[var(--pf-ink)] object-contain shadow-[8px_8px_0_var(--pf-shadow)] [image-rendering:pixelated]"
                  />
                ) : (
                  <div className="grid place-items-center gap-4 text-center text-[var(--pf-muted)]">
                    <SparklesIcon className="size-12 text-[var(--pf-acid)]" />
                    <span className="text-xs uppercase tracking-[0.24em]">
                      等待開始鍛造
                    </span>
                  </div>
                )}
              </div>
              {error ? (
                <div className="border border-[var(--pf-danger)] bg-[var(--pf-danger-soft)] p-3 text-sm text-[var(--pf-danger)]">
                  {error}
                </div>
              ) : null}
              {result ? (
                <div className="grid gap-3">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <ResultDownload href={result.sprite_url} label="精靈圖" />
                    <ResultDownload href={result.preview_url} label="預覽圖" />
                    <ResultDownload href={result.render_url} label="原始圖" />
                  </div>
                  <div className="grid gap-2 border border-[var(--pf-line)] bg-[var(--pf-field)] p-3 text-xs leading-5 text-[var(--pf-muted)]">
                    <span className="text-[var(--pf-acid)]">
                      種子 {result.seed} / {result.llm_source} /{' '}
                      {result.mock ? '模擬' : 'SDXL'}
                    </span>
                    <p className="line-clamp-4">{result.prompt}</p>
                  </div>
                </div>
              ) : null}
              <button
                type="button"
                onClick={handleGenerate}
                disabled={isGenerating || !canGenerate}
                className="pf-button pf-button-primary min-h-12 w-full"
              >
                {isGenerating ? (
                  <Loader2Icon className="size-5 animate-spin" />
                ) : (
                  <SparklesIcon className="size-5" />
                )}
                {isGenerating
                  ? '生成中'
                  : canGenerate
                    ? '生成素材'
                    : '請先放入基礎模型'}
              </button>
            </section>

            <section className="pf-panel">
              <div className="pf-panel-title">
                <SlidersHorizontalIcon className="size-5 text-[var(--pf-warn)]" />
                推論控制
              </div>
              <FieldGroup label="基礎模型">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                  <select
                    value={payload.base_model}
                    onChange={(event) =>
                      setField('base_model', event.target.value)
                    }
                    className="pf-input"
                    disabled={!hasBaseModelCandidates}
                  >
                    {hasBaseModelCandidates ? (
                      baseModelCandidates.map((candidate) => (
                        <option key={candidate} value={candidate}>
                          {candidateLabel(candidate)}
                        </option>
                      ))
                    ) : (
                      <option value="">models/ 目前沒有基礎模型檔案</option>
                    )}
                  </select>
                  <label
                    className={`pf-icon-button h-11 w-11 cursor-pointer ${
                      uploadingKind !== null
                        ? 'pointer-events-none opacity-60'
                        : ''
                    }`}
                    title="上傳基礎模型"
                    aria-label="上傳基礎模型"
                  >
                    {uploadingKind === 'base_model' ? (
                      <Loader2Icon className="size-4 animate-spin" />
                    ) : (
                      <PlusIcon className="size-4" />
                    )}
                    <input
                      type="file"
                      accept=".safetensors,.ckpt,.pt"
                      className="sr-only"
                      disabled={uploadingKind !== null}
                      onChange={(event) =>
                        handleModelUpload('base_model', event)
                      }
                    />
                  </label>
                </div>
              </FieldGroup>
              <FieldGroup label="LoRA">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                  <select
                    value={payload.lora_model}
                    onChange={(event) =>
                      setField('lora_model', event.target.value)
                    }
                    className="pf-input"
                    disabled={!hasLoraCandidates}
                  >
                    {hasLoraCandidates ? (
                      loraCandidates.map((candidate) => (
                        <option key={candidate} value={candidate}>
                          {candidateLabel(candidate)}
                        </option>
                      ))
                    ) : (
                      <option value="">loras/ 目前沒有 LoRA 檔案</option>
                    )}
                  </select>
                  <label
                    className={`pf-icon-button h-11 w-11 cursor-pointer ${
                      uploadingKind !== null
                        ? 'pointer-events-none opacity-60'
                        : ''
                    }`}
                    title="上傳 LoRA"
                    aria-label="上傳 LoRA"
                  >
                    {uploadingKind === 'lora' ? (
                      <Loader2Icon className="size-4 animate-spin" />
                    ) : (
                      <PlusIcon className="size-4" />
                    )}
                    <input
                      type="file"
                      accept=".safetensors,.ckpt,.pt"
                      className="sr-only"
                      disabled={uploadingKind !== null}
                      onChange={(event) => handleModelUpload('lora', event)}
                    />
                  </label>
                </div>
              </FieldGroup>
              <div className="grid gap-3 sm:grid-cols-3">
                <NumberInput
                  label="LoRA 強度"
                  value={payload.lora_scale}
                  min={0}
                  max={1.5}
                  step={0.05}
                  onChange={(value) => setNumberField('lora_scale', value)}
                />
                <NumberInput
                  label="步數"
                  value={payload.steps}
                  min={1}
                  max={80}
                  onChange={(value) => setNumberField('steps', value)}
                />
                <NumberInput
                  label="引導強度"
                  value={payload.guidance_scale}
                  min={1}
                  max={15}
                  step={0.5}
                  onChange={(value) => setNumberField('guidance_scale', value)}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <NumberInput
                  label="寬度"
                  value={payload.width}
                  min={512}
                  max={1536}
                  step={64}
                  onChange={(value) => setNumberField('width', value)}
                />
                <NumberInput
                  label="高度"
                  value={payload.height}
                  min={512}
                  max={1536}
                  step={64}
                  onChange={(value) => setNumberField('height', value)}
                />
                <NumberInput
                  label="精靈尺寸"
                  value={payload.sprite_size}
                  min={16}
                  max={256}
                  step={16}
                  onChange={(value) => setNumberField('sprite_size', value)}
                />
                <NumberInput
                  label="色彩數"
                  value={payload.palette_colors}
                  min={2}
                  max={256}
                  onChange={(value) => setNumberField('palette_colors', value)}
                />
              </div>
              <FieldLabel label="隨機種子">
                <input
                  value={payload.seed}
                  onChange={(event) => setField('seed', event.target.value)}
                  className="pf-input"
                  placeholder="隨機"
                />
              </FieldLabel>
              <div className="grid gap-3 border border-[var(--pf-line)] bg-[var(--pf-field)] p-3 text-xs leading-5 text-[var(--pf-muted)]">
                <div className="flex items-center gap-2 text-[var(--pf-paper)]">
                  <CpuIcon className="size-4 text-[var(--pf-acid)]" />
                  {runtime?.gpu_name ?? 'GPU 讀取中'}
                </div>
                <div className="flex items-center gap-2">
                  <MemoryStickIcon className="size-4 text-[var(--pf-cyan)]" />
                  {runtime?.loaded_base_model ?? '尚未載入 SDXL pipeline'}
                </div>
                <div className="truncate">API {API_BASE_URL}</div>
              </div>
            </section>
          </form>

          {result ? (
            <section className="grid gap-4 lg:grid-cols-2">
              <div className="pf-panel">
                <div className="pf-panel-title">LLM 規格</div>
                <pre className="pf-code">
                  {JSON.stringify(result.spec, null, 2)}
                </pre>
              </div>
              <div className="pf-panel">
                <div className="pf-panel-title">負向提示詞</div>
                <pre className="pf-code whitespace-pre-wrap">
                  {result.negative_prompt}
                </pre>
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </main>
  );
}
