import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/crm/server/svc';
import { notifyAdmin } from '@/lib/telegram';
import { areas, faults, screens, signals } from '@/lib/incident-types';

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
  if (!Number.isInteger(length) || length < 1 || length > 192) return reply(false, 400);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return reply(false, 400);
  try {
    if (body.kind === 'diagnostic' && Object.keys(body).length === 1) return await diagnostic();
    const { area, kind, screen, signal, status } = body;
    if (Object.keys(body).some(k => !['area','kind','screen','signal','status'].includes(k)) ||
        !areas.includes(area) || !faults.includes(kind) ||
        (screen !== undefined && !screens.includes(screen)) || (signal !== undefined && !signals.includes(signal)) ||
        (status !== undefined && (!Number.isInteger(status) || status < 500 || status > 599))) return reply(false, 400);
    const now = Date.now();
    const key = 'ops.incident.' + area;
    if ((cooldown.get(key) || 0) > now) return reply();
    cooldown.set(key, now + 30000);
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
    const ref = crypto.randomUUID().slice(0,13);
    const version = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0,10) || 'local';
    console.error('[browser incident]', ref, area, kind, screen, signal, status);
    return reply(await notifyAdmin([
      '[' + (kind === 'network' ? 'MEDIUM' : 'HIGH') + '] MECE | browser report | ' + version + ' | ' + ref,
      new Date(now).toISOString() + ' | ' + area + ' | ' + kind,
      [screen, signal, status ? 'HTTP ' + status : null].filter(Boolean).join(' | '),
      kind === 'network' ? 'Check availability and connection errors.' : 'Check browser and server logs for this screen and time.',
    ].filter(Boolean).join('\n'), 'errors'));
  } catch {
    return reply(false, 503);
  }
}
