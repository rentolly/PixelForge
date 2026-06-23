# PixelForge 前端

PixelForge 的 Next.js 工作台，用來操作文字驅動的像素風遊戲素材生成流程。

## 技術棧

- Next.js 16 App Router
- React 19
- TypeScript
- Tailwind CSS
- lucide-react icons
- pnpm

## 主要檔案

```text
frontend/
├── src/app/page.tsx
├── src/app/_components/pixelforge-workbench.tsx
├── src/app/_components/health-check.tsx
├── src/app/globals.css
└── src/lib/api.ts
```

## 環境變數

```text
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
```

## 本機開發

```bash
pnpm install
pnpm dev
```

開啟 `http://localhost:3001`。

## 檢查指令

```bash
pnpm lint
pnpm type-check
pnpm build
```
