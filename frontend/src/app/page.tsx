import { PixelForgeWorkbench } from './_components/pixelforge-workbench';
import type { RuntimeStatus } from '@/lib/api';

export const dynamic = 'force-dynamic';

const INTERNAL_API_BASE_URL =
  process.env.INTERNAL_API_BASE_URL?.replace(/\/$/, '') ?? 'http://localhost:8000';

async function getInitialRuntime(): Promise<RuntimeStatus | null> {
  try {
    const response = await fetch(`${INTERNAL_API_BASE_URL}/api/runtime/`, {
      cache: 'no-store',
    });

    if (!response.ok) {
      return null;
    }

    return (await response.json()) as RuntimeStatus;
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const initialRuntime = await getInitialRuntime();
  return <PixelForgeWorkbench initialRuntime={initialRuntime} />;
}
