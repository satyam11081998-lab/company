'use client';

import { useEffect } from 'react';
import { screenFor, type BrowserContext } from '@/lib/incident-types';
import { reportFault } from '@/lib/user-errors';

function watched(input: RequestInfo | URL, init?: RequestInit): BrowserContext['signal'] | false {
  try {
    const request = input instanceof Request ? input : undefined;
    const url = new URL(request?.url ?? String(input), window.location.href);
    if (url.origin === window.location.origin) {
      if (url.pathname.startsWith('/api/incidents')) return false;
      if (url.pathname.startsWith('/api/')) return 'website API';
      return new Headers(init?.headers || request?.headers).has('next-action') ? 'server action' : false;
    }
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin === url.origin) return 'database';
    if (process.env.NEXT_PUBLIC_API_URL && new URL(process.env.NEXT_PUBLIC_API_URL).origin === url.origin) return 'backend';
    if (process.env.NEXT_PUBLIC_II_API_URL && new URL(process.env.NEXT_PUBLIC_II_API_URL).origin === url.origin) return 'interview service';
    return false;
  } catch { return false; }
}

export default function IncidentMonitor() {
  useEffect(() => {
    const crash = (event: ErrorEvent | PromiseRejectionEvent) => {
      const reason = 'reason' in event ? event.reason : event.error;
      if (reason?.name === 'AbortError' || reason?.digest?.startsWith?.('NEXT_REDIRECT')) return;
      const signal = reason instanceof TypeError ? 'TypeError' : reason instanceof ReferenceError ? 'ReferenceError'
        : reason instanceof SyntaxError ? 'SyntaxError' : reason instanceof RangeError ? 'RangeError'
        : 'reason' in event ? 'unhandled rejection' : 'page error';
      void reportFault('page', undefined, false, { screen: screenFor(location.pathname), signal });
    };
    window.addEventListener('error', crash);
    window.addEventListener('unhandledrejection', crash);
    const original = window.fetch;
    const monitor: typeof window.fetch = async (input, init) => {
      const signal = watched(input, init);
      if (!signal) return original.call(window, input, init);
      try {
        const response = await original.call(window, input, init);
        if (response.status >= 500) {
          void reportFault('service', undefined, response.headers.get('X-MECE-Reported') === '1', { signal, status:response.status, screen:screenFor(location.pathname) });
        }
        return response;
      } catch (error) {
        if ((error as Error)?.name !== 'AbortError') void reportFault('network', undefined, false, { signal, screen:screenFor(location.pathname) });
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
