import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { notifyAdmin } from '@/lib/telegram';
import { withIncident } from '@/lib/server-incidents';

export const dynamic = 'force-dynamic';

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 4;
const hits = new Map<string, number[]>();

function throttled(key: string): boolean {
  const now = Date.now();
  const arr = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  arr.push(now);
  hits.set(key, arr);
  return arr.length > MAX_PER_WINDOW;
}

/**
 * Best-effort Telegram notification for practice ratings submitted inside Iris
 * (`components/feedback-prompt.tsx`). The rating row is saved by the existing
 * client insert into `public.feedback`; this endpoint only forwards it to the
 * dedicated feedback Telegram chat after verifying the signed-in user.
 */
async function servePOST(req: Request) {
  const origin = req.headers.get('origin');
  if (origin && origin !== new URL(req.url).origin) {
    return NextResponse.json({ ok: false }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.is_anonymous) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  if (throttled(user.id)) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }

  const rawRating = Number(body.rating);
  const rating = Number.isInteger(rawRating) && rawRating >= 1 && rawRating <= 5 ? rawRating : null;
  const working = typeof body.working_well === 'string' ? body.working_well.trim().slice(0, 2000) : '';
  const improve = typeof body.improve === 'string' ? body.improve.trim().slice(0, 2000) : '';
  const allowTestimonial = body.allow_testimonial === true;
  const displayName = allowTestimonial && typeof body.display_name === 'string'
    ? body.display_name.trim().slice(0, 80)
    : '';

  const stars = rating ? '★'.repeat(rating) + '☆'.repeat(5 - rating) + ` (${rating}/5)` : 'Not selected';
  const notified = await notifyAdmin(
    [
      '⭐ New practice rating (from Iris)',
      `Rating: ${stars}`,
      `User: ${user.email || user.id}`,
      working ? `Working well: ${working}` : '',
      improve ? `Wants improved: ${improve}` : '',
      `Testimonial consent: ${allowTestimonial ? `Yes${displayName ? ` (${displayName})` : ''}` : 'No'}`,
    ].filter(Boolean).join('\n'),
    'feedback',
  );
  return NextResponse.json({ ok: true, notified });
}

export const POST = withIncident('/api/feedback/rating', 'POST', servePOST);
