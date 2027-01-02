import { withIncident, reportServerIncident } from '@/lib/server-incidents';
import { NextResponse } from 'next/server';

// Runs on the EDGE runtime, pinned to bom1 next to Supabase. `force-dynamic`
// keeps the endpoint from ever being cached.
//
// 2026-10-07: the inserts are two plain PostgREST POSTs instead of a
// @supabase/supabase-js service client. Vercel now bills this route on Fluid
// Active CPU (14s per 12h, ~80ms a call), and most of that was the client:
// loading the library on a cold start, then building auth + realtime clients
// and reading a (non-existent) session on every insert. Keep the two tables
// independent. Only retry when we can deduplicate a lost acknowledgement.
export const runtime = 'edge';
export const preferredRegion = 'bom1';
export const dynamic = 'force-dynamic';

interface RawEvent {
  kind?: string;
  sid?: string;
  uid?: string | null;
  path?: string;
  ref?: string | null;
  dur?: number;
  dev?: string;
  ua?: string | null;
  // Action-specific fields
  action?: string;
  category?: string;
  label?: string;
  value?: Record<string, unknown> | null;
}

interface CleanPageEvent {
  session_id: string;
  user_id: string | null;
  kind: 'view' | 'leave';
  path: string;
  referrer: string | null;
  duration_ms: number | null;
  device: 'mobile' | 'desktop' | null;
  ua: string | null;
}

interface CleanActionEvent {
  session_id: string;
  user_id: string | null;
  path: string;
  action: string;
  category: string | null;
  label: string | null;
  value: Record<string, unknown> | null;
  device: 'mobile' | 'desktop' | null;
}

const s = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.length ? v.slice(0, max).replace(/\0/g, '') || null : null;

const userId = (v: unknown) => typeof v === 'string' &&
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v) ? v : null;

// Use the unique ingest_id indexes from 0089. A failure in one table is
// reported independently and never changes the visitor response.
async function insertRows(
  supabaseUrl: string,
  serviceKey: string,
  table: 'page_events' | 'user_actions',
  rows: object[],
): Promise<void> {
  try {
    const endpoint = new URL(`rest/v1/${table}`, supabaseUrl.endsWith('/') ? supabaseUrl : `${supabaseUrl}/`);
    endpoint.searchParams.set('on_conflict', 'ingest_id');
    // Never trust an incoming deduplication key. Reuse these exact bytes on retry.
    const body = JSON.stringify(rows.map(row => ({ ...row, ingest_id: crypto.randomUUID() })));
    for (let attempt = 1; attempt <= 2; attempt++) {
      const operation = 'Insert ' + table + ' | attempt ' + attempt;
      let res: Response;
      try {
        res = await fetch(endpoint.toString(), {
          method: 'POST',
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
            'Content-Type': 'application/json',
            'Content-Profile': 'public',
            Prefer: 'resolution=ignore-duplicates,return=minimal',
          },
          body,
          signal: AbortSignal.timeout(3000),
        });
      } catch (error) {
        if (attempt === 1) {
          await new Promise(resolve => setTimeout(resolve, 150));
          continue;
        }
        await reportServerIncident('/api/track','POST','partial',operation + ' | transport',error);
        return;
      }
      if (res.ok) {
        await res.text().catch(() => '');
        return;
      }
      const detail = await res.json().catch(() => null);
      if (attempt === 1 && [408, 500, 502, 503, 504].includes(res.status)) {
        await new Promise(resolve => setTimeout(resolve, 150));
        continue;
      }
      const code = typeof detail?.code === 'string' ? detail.code : undefined;
      await reportServerIncident('/api/track','POST','partial',operation,{ status: res.status, code });
      return;
    }
  } catch (error) {
    await reportServerIncident('/api/track','POST','partial','Insert ' + table,error);
  }
}

/**
 * Best-effort ingest for PageTracker and useTrackAction.
 *
 * Accepts three event kinds:
 * - `view` / `leave` → inserted into `page_events` (unchanged behaviour)
 * - `action` → inserted into the new `user_actions` table
 *
 * Public endpoint (guests are tracked too), but writes go through the SERVICE
 * client server-side — both tables have RLS on with no policies, so they are
 * unreadable/unwritable from any client.
 *
 * Always returns 200-ish; a tracking failure must never surface to the visitor.
 */
async function servePOST(req: Request): Promise<Response> {
  try {
    const body = (await req.json().catch(() => null)) as unknown;
    if (!body || typeof body !== 'object') return NextResponse.json({ ok: false });

    const raw: RawEvent[] = Array.isArray((body as { events?: unknown }).events)
      ? ((body as { events: RawEvent[] }).events)
      : [body as RawEvent];

    const pageEvents: CleanPageEvent[] = [];
    const actionEvents: CleanActionEvent[] = [];

    for (const e of raw.slice(0, 20)) {
      if (!e || typeof e !== 'object' || Array.isArray(e)) continue;
      if (e.kind === 'action') {
        // Action event → user_actions table
        const actionName = s(e.action, 128);
        if (!actionName) continue; // skip actions without a name
        actionEvents.push({
          session_id: s(e.sid, 64) ?? 'anon',
          user_id: userId(e.uid),
          path: s(e.path, 512) ?? '/',
          action: actionName,
          category: s(e.category, 64),
          label: s(e.label, 256),
          value: e.value && typeof e.value === 'object' ? e.value : null,
          device: e.dev === 'mobile' ? 'mobile' : e.dev === 'desktop' ? 'desktop' : null,
        });
      } else {
        // Page event (view/leave) → page_events table (unchanged)
        pageEvents.push({
          session_id: s(e.sid, 64) ?? 'anon',
          user_id: userId(e.uid),
          kind: e.kind === 'leave' ? 'leave' : 'view',
          path: s(e.path, 512) ?? '/',
          referrer: s(e.ref, 512),
          duration_ms:
            typeof e.dur === 'number' && Number.isFinite(e.dur)
              ? Math.max(0, Math.min(3_600_000, Math.round(e.dur)))
              : null,
          device: e.dev === 'mobile' ? 'mobile' : e.dev === 'desktop' ? 'desktop' : null,
          ua: s(e.ua, 256),
        });
      }
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    // supabase-js threw here when either was missing → the catch below.
    if (!url || !key) {
      await reportServerIncident('/api/track','POST','partial','Missing analytics configuration');
      return NextResponse.json({ ok: false });
    }

    // Insert page events (view/leave) and action events. Independent tables,
    // so the two writes run side by side.
    await Promise.all([
      pageEvents.length ? insertRows(url, key, 'page_events', pageEvents) : null,
      actionEvents.length ? insertRows(url, key, 'user_actions', actionEvents) : null,
    ]);

    return NextResponse.json({ ok: true });
  } catch {
    // Never break the page over analytics.
    return NextResponse.json({ ok: false });
  }
}

export const POST = withIncident('/api/track', 'POST', servePOST);
