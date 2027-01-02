import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { createServiceClient } from '@/lib/crm/server/svc';
import { notifyAdmin } from '@/lib/telegram';
import { withIncident } from '@/lib/server-incidents';

export const dynamic = 'force-dynamic';

const EVENT_TYPES = new Set([
  'opened',
  'question',
  'instant_question',
  'guide_opened',
  'vote',
  'destination_clicked',
  'contact_clicked',
  'feedback_opened',
  'feedback_sent',
]);
const MARKETS = new Set(['IN', 'US', 'EU']);
const SOURCES = new Set(['primary', 'backup', 'local', 'instant']);
const SENSITIVE = /@|https?:\/\/|www\.|(?:\d[\s.()+-]*){5}|[a-z0-9_-]{26,}|\b(?:bearer|cvv|cvc|upi pin|api key|secret|token|otp|password|passcode)\b|(?:pay|order|sub|rzp)_[a-z0-9_]+/i;
const SAFE_ATOM = /^[a-z0-9_-]{1,32}$/;

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 20;
const hits = new Map<string, number[]>();

function throttled(ip: string): boolean {
  const now = Date.now();
  const arr = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  arr.push(now);
  hits.set(ip, arr);
  return arr.length > MAX_PER_WINDOW;
}

function clientIp(): string {
  const h = headers();
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
}

function atom(v: unknown): string | null {
  return typeof v === 'string' && SAFE_ATOM.test(v) ? v : null;
}

/**
 * Records non-sensitive Iris interactions in `public.iris_events` and forwards
 * high-signal product notes (instant/local questions, unmatched asks, "No" votes,
 * and email-team clicks) to the dedicated feedback Telegram chat.
 *
 * Always fail-safe and privacy-preserving: never stores user identity, never
 * forwards emails/URLs/OTPs/phones/payment IDs, and tolerates missing migration.
 */
async function servePOST(req: Request) {
  const origin = req.headers.get('origin');
  if (origin && origin !== new URL(req.url).origin) {
    return NextResponse.json({ ok: false }, { status: 403 });
  }
  if (throttled(clientIp())) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const eventType = typeof body.event_type === 'string' ? body.event_type : '';
  if (!EVENT_TYPES.has(eventType)) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const market = typeof body.market === 'string' && MARKETS.has(body.market) ? body.market : null;
  const pageTopic = atom(body.page);
  const previousTopic = atom(body.previous);
  const topic = atom(body.topic);
  const source = typeof body.source === 'string' && SOURCES.has(body.source) ? body.source : null;
  const helpful = typeof body.helpful === 'boolean' ? body.helpful : null;
  const unmatched = body.unmatched === true || topic === 'unknown';

  let question: string | null = null;
  if (typeof body.question === 'string') {
    const trimmed = body.question.trim().slice(0, 350);
    if (trimmed && !SENSITIVE.test(trimmed)) question = trimmed;
  }

  // 1. Persist for product review (best-effort — tolerates migration 0087 pending).
  try {
    const db = createServiceClient();
    await db.from('iris_events').insert({
      event_type: eventType,
      market,
      page_topic: pageTopic,
      previous_topic: previousTopic,
      topic,
      source,
      helpful,
      unmatched,
      question,
    });
  } catch {
    /* migration 0087 may not be applied yet; Telegram note still delivers */
  }

  // 2. Forward high-signal events to Telegram feedback chat.
  // AI-routed questions are already sent by backend /iris/help (avoid duplicates).
  let notified = false;
  let note: string | null = null;
  if (eventType === 'instant_question' && question) {
    note = [
      unmatched ? '❓ Iris unmatched ask (instant)' : '💬 Iris question (instant)',
      `Market: ${market || '—'} | Screen: ${pageTopic || '—'}${previousTopic ? ` | Prev: ${previousTopic}` : ''}`,
      `Topic: ${topic || 'unknown'} (instant)`,
      `Asked: "${question}"`,
    ].join('\n');
  } else if (eventType === 'question' && question && source === 'local') {
    note = [
      unmatched ? '❓ Iris unmatched ask (offline/local)' : '💬 Iris question (offline/local)',
      `Market: ${market || '—'} | Screen: ${pageTopic || '—'}${previousTopic ? ` | Prev: ${previousTopic}` : ''}`,
      `Topic: ${topic || 'unknown'} (local)`,
      `Asked: "${question}"`,
    ].join('\n');
  } else if (eventType === 'vote' && helpful === false) {
    note = [
      '👎 Iris answer did not help',
      `Market: ${market || '—'} | Screen: ${pageTopic || '—'} | Topic: ${topic || '—'}`,
      'User clicked "No" on Did this help? — consider improving this guide.',
    ].join('\n');
  } else if (eventType === 'contact_clicked') {
    note = [
      '📧 User clicked Email team from Iris',
      `Market: ${market || '—'} | Screen: ${pageTopic || '—'} | Topic: ${topic || '—'}`,
    ].join('\n');
  }

  if (note) {
    notified = await notifyAdmin(note, 'feedback');
  }
  return NextResponse.json({ ok: true, notified });
}

export const POST = withIncident('/api/iris/event', 'POST', servePOST);
