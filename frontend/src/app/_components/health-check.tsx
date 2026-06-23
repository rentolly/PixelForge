'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCwIcon } from 'lucide-react';
import { buildApiUrl } from '@/lib/api';
import { cn } from '@/lib/utils';

type HealthState = 'checking' | 'online' | 'offline';

export function HealthCheck() {
  const [state, setState] = useState<HealthState>('checking');

  const requestHealth = useCallback(async (): Promise<HealthState> => {
    try {
      const response = await fetch(buildApiUrl('/api/health/'), {
        cache: 'no-store',
      });

      return response.ok ? 'online' : 'offline';
    } catch {
      return 'offline';
    }
  }, []);

  const checkHealth = useCallback(async () => {
    setState('checking');
    setState(await requestHealth());
  }, [requestHealth]);

  useEffect(() => {
    let active = true;

    void requestHealth().then((nextState) => {
      if (active) {
        setState(nextState);
      }
    });

    return () => {
      active = false;
    };
  }, [requestHealth]);

  const label =
    state === 'online'
      ? 'API 已連線'
      : state === 'offline'
        ? 'API 離線'
        : 'API 檢查中';

  return (
    <div className="flex items-center gap-2 border border-[var(--pf-line)] bg-[var(--pf-panel)] px-2 py-1.5 text-xs uppercase tracking-[0.18em] text-card-foreground shadow-[4px_4px_0_var(--pf-shadow)]">
      <span
        className={cn(
          'size-2 rounded-full',
          state === 'online' && 'bg-emerald-500',
          state === 'offline' && 'bg-destructive',
          state === 'checking' && 'bg-muted-foreground'
        )}
      />
      <span className="min-w-24 text-[var(--pf-muted)]">{label}</span>
      <button
        type="button"
        onClick={checkHealth}
        className="inline-flex size-7 items-center justify-center border border-[var(--pf-line)] text-[var(--pf-muted)] transition-colors hover:bg-[var(--pf-acid)] hover:text-[var(--pf-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pf-acid)] disabled:pointer-events-none disabled:opacity-50"
        aria-label="重新檢查 API 狀態"
        title="重新檢查 API 狀態"
      >
        <RefreshCwIcon className="size-4" />
      </button>
    </div>
  );
}
