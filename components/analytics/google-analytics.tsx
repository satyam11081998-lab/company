'use client';

import { Suspense, useEffect } from 'react';
import Script from 'next/script';
import { usePathname, useSearchParams } from 'next/navigation';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const RAW_GA_ID = (process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || '').trim();
const GA_ID = /^(G|GT|AW)-[A-Z0-9-]+$/i.test(RAW_GA_ID) ? RAW_GA_ID : '';

/** Fire a custom GA4 event safely (no-op when GA4 is not configured). */
export function trackGaEvent(
  eventName: string,
  params?: Record<string, string | number | boolean | undefined>
) {
  if (!GA_ID || typeof window === 'undefined' || typeof window.gtag !== 'function') {
    return;
  }
  window.gtag('event', eventName, params || {});
}

function GaPageView({ gaId }: { gaId: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!pathname || pathname.startsWith('/admin')) return;
    if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
    const qs = searchParams?.toString();
    const pagePath = qs ? `${pathname}?${qs}` : pathname;
    window.gtag('event', 'page_view', {
      send_to: gaId,
      page_path: pagePath,
      page_location: window.location.href,
      page_title: document.title,
    });
  }, [gaId, pathname, searchParams]);

  return null;
}

/**
 * Google Analytics 4 loader + App Router SPA navigation tracker.
 * Inactive until NEXT_PUBLIC_GA_MEASUREMENT_ID (e.g. G-XXXXXXXXXX) is set.
 */
export default function GoogleAnalytics() {
  if (!GA_ID) return null;

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
        strategy="afterInteractive"
        crossOrigin="anonymous"
      />
      <Script id="ga4-init" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          window.gtag = gtag;
          gtag('js', new Date());
          gtag('config', '${GA_ID}', { send_page_view: false, anonymize_ip: true });
        `}
      </Script>
      <Suspense fallback={null}>
        <GaPageView gaId={GA_ID} />
      </Suspense>
    </>
  );
}
