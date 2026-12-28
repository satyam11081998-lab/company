'use client';

import { useEffect } from 'react';
import { reportFault } from '@/lib/user-errors';

function watched(input: RequestInfo | URL, init?: RequestInit) {
  try {
    const request = input instanceof Request ? input : undefined;
    const url = new URL(request?.url ?? String(input), window.location.href);
    if (url.origin === window.location.origin) {
      if (url.pathname.startsWith('/api/incidents')) return false;
      return url.pathname.startsWith('/api/') || new Headers(init?.headers || request?.headers).has('next-action');
    }
    return [process.env.NEXT_PUBLIC_API_URL, process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_II_API_URL].some(base => base && new URL(base).origin === url.origin);
  } catch { return false; }
}

export default function IncidentMonitor() {
  useEffect(() => {
    const crash = (event: ErrorEvent | PromiseRejectionEvent) => {
      const reason = 'reason' in event ? event.reason : event.error;
      if (reason?.name === 'AbortError' || reason?.digest?.startsWith?.('NEXT_REDIRECT')) return;
      void reportFault('page');
    };
    window.addEventListener('error', crash);
    window.addEventListener('unhandledrejection', crash);
    const original = window.fetch;
    const monitor: typeof window.fetch = async (input, init) => {
      if (!watched(input, init)) return original.call(window, input, init);
      try {
        const response = await original.call(window, input, init);
        if (response.status >= 500) {
          void reportFault('service', undefined, response.headers.get('X-MECE-Reported') === '1');
        }
        return response;
      } catch (error) {
        if ((error as Error)?.name !== 'AbortError') void reportFault('network');
        throw error;
      }
    };
    window.fetch = monitor;
    return () => {
      if (window.fetch === monitor) window.fetch = original;
      window.removeEventListener('error', crash);
      window.removeEventListener('unhandledrejection', crash);
    };
  }, []);
  return null;
}
