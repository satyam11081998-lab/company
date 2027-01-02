import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/crm/server/svc';
import { notifyAdmin } from '@/lib/telegram';
import { areas, faults, screens, signals, sources, platforms, browsers, traps, validBundle } from '@/lib/incident-types';

function guidance(signal: string, source: string, kind: string) {
  if (source === 'extension') return 'Reproduce with extensions disabled and compare.';
  switch (signal) {
    case 'chunk load': return 'Check static asset 404s, client version and deploy timing.';
    case 'opaque script': return 'Check cross-origin scripts and CORS. Browser withheld the exception.';
    case 'resize loop': return 'Inspect ResizeObserver callbacks for layout writes in the same frame.';
    case 'storage blocked': case 'storage full': case 'SecurityError':
      return 'Reproduce with storage blocked or full. Check cookie and storage guards.';
    case 'hydration': return 'Compare server markup and the first client render.';
    case 'DOM mismatch': return 'Check DOM changes from translation tools, extensions and React.';
    case 'failed fetch': return 'Check connectivity and failed network requests.';
    default: return kind === 'network' ? 'Check availability and connection errors.'
      : 'Match the release, screen and reference in Vercel logs. Inspect the reported bundle position if present.';
  }
}

const reply = (notified = false, status = 200) =>
  NextResponse.json({ notified }, { status, headers: { 'Cache-Control': 'no-store' } });
const cooldown = new Map<string, number>();

// One diagnostic can run only after a server-side operator requests it.
// The caller cannot set the destination, copy or authorization state.
async function diagnostic() {
  const db = createServiceClient();
  const now = Date.now();
  const key = 'ops.telegram.test';
  const { data } = await db.from('crm_settings')
    .update({ value: { state: 'claimed' }, updated_at: new Date(now).toISOString() })
    .eq('key', key).eq('value->>state', 'requested')
    .gt('updated_at', new Date(now - 120000).toISOString()).select('key').maybeSingle();
  if (!data) return reply(false, 404);
  const notified = await notifyAdmin('MECE | TEST ONLY | Website incident alerts. No user action or customer data. No action needed.', 'errors');
  await db.from('crm_settings').update({
    value: { state: notified ? 'acknowledged' : 'unconfirmed' }, updated_at: new Date().toISOString(),
  }).eq('key', key).eq('value->>state', 'claimed');
  return reply(notified);
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) return reply(false, 403);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply(false, 415);
  const length = Number(request.headers.get('content-length'));
  if (!Number.isInteger(length) || length < 1 || length > 384) return reply(false, 400);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return reply(false, 400);
  try {
    if (body.kind === 'diagnostic' && Object.keys(body).length === 1) return await diagnostic();
    const { area, kind, screen, signal, status, source, platform, browser, trap, bundle } = body;
    if (Object.keys(body).some(k => !['area','kind','screen','signal','status','source','platform','browser','trap','bundle'].includes(k)) ||
        !areas.includes(area) || !faults.includes(kind) ||
        (screen !== undefined && !screens.includes(screen)) || (signal !== undefined && !signals.includes(signal)) ||
        (source !== undefined && !sources.includes(source)) || (platform !== undefined && !platforms.includes(platform)) ||
        (browser !== undefined && !browsers.includes(browser)) || (trap !== undefined && !traps.includes(trap)) ||
        (bundle !== undefined && (source !== 'bundle' || !validBundle(bundle))) ||
        (status !== undefined && (!Number.isInteger(status) || status < 500 || status > 599))) return reply(false, 400);
    const now = Date.now();
    const advisory = kind === 'network' || (kind === 'page' && trap === 'window' && signal === 'resize loop');
    const ref = crypto.randomUUID().slice(0,13);
    const version = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0,10) || 'local';
    const detail = [screen, signal, status ? 'HTTP ' + status : null, trap, source, bundle, browser, platform].filter(Boolean).join(' | ');
    // A non-fatal browser warning must never suppress a crash in the same area.
    const key = 'ops.incident.' + area + (advisory ? '.warning' : '');
    if ((cooldown.get(key) || 0) > now) return reply();
    cooldown.set(key, now + 30000);
    console.error('[browser incident]', ref, version, area, kind, detail);
    // Atomic claim across serverless instances. Never persist request data.
    const db = createServiceClient();
    const row = { key, value: { kind }, updated_at: new Date(now).toISOString() };
    const { error } = await db.from('crm_settings').insert(row);
    if (error) {
      if (error.code !== '23505') return reply(false, 503);
      const { data } = await db.from('crm_settings').update(row).eq('key', key)
        .lt('updated_at', new Date(now - 30000).toISOString()).select('key').maybeSingle();
      if (!data) return reply();
    }
    return reply(await notifyAdmin([
      '[' + (advisory ? 'MEDIUM' : 'HIGH') + '] MECE | browser report | ' + version + ' | ' + ref,
      new Date(now).toISOString() + ' | ' + area + ' | ' + kind,
      detail, guidance(signal, source, kind),
    ].filter(Boolean).join('\n'), 'errors'));
  } catch {
    return reply(false, 503);
  }
}
