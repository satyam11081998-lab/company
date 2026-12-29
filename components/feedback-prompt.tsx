'use client';

import { useState } from 'react';
import { Star } from 'lucide-react';

const DONE_KEY = 'mece_feedback_done';
export function canRate(completed: number) {
  if (completed < 5) return false;
  try {
    const last = Number(localStorage.getItem('mece_feedback_snooze') || 0);
    return localStorage.getItem(DONE_KEY) !== '1' && Date.now() - last >= 86400000;
  } catch { return true; }
}

// Optional practice survey. It opens only from Iris, never on a timer.
export default function FeedbackPrompt({ onSent }: { onSent: () => void }) {
  const [rating, rate] = useState(0);
  const [allow, permit] = useState(false);
  const [sending, busy] = useState(false);
  const [failed, fail] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;
    const form = new FormData(e.currentTarget);
    const value = (field: string) => String(form.get(field) || '').trim() || null;
    busy(true);
    fail(false);
    try {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || user.is_anonymous) throw new Error('Sign in required');
      const row = {
        user_id: user.id, rating: rating || null, working_well: value('working'), improve: value('improve'),
        allow_testimonial: allow, display_name: allow ? value('name') : null,
      };
      const { error } = await supabase.from('feedback').insert(row);
      if (error) throw error;
      try {
        const body = JSON.stringify({
          rating: row.rating,
          working_well: row.working_well,
          improve: row.improve,
          allow_testimonial: row.allow_testimonial,
          display_name: row.display_name,
        });
        if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
          navigator.sendBeacon('/api/feedback/rating', new Blob([body], { type: 'application/json' }));
        }
      } catch { /* Telegram forward is optional */ }
      try { localStorage.setItem(DONE_KEY, '1'); } catch { /* storage is optional */ }
      onSent();
    } catch { fail(true); }
    finally { busy(false); }
  }
  const field = 'mt-1 w-full rounded-lg border border-border bg-background p-2 text-sm';
  return (
    <form onSubmit={submit} className="space-y-3 text-sm">
      <fieldset>
        <legend>Would you recommend MECE to a friend?</legend>
        <div className="mt-1 flex">
          {[1,2,3,4,5].map(n => (
            <button key={n} type="button" aria-label={n + (n === 1 ? ' star' : ' stars')} aria-pressed={rating === n}
              onClick={() => rate(n)} className="p-2">
              <Star aria-hidden className={rating >= n ? 'fill-amber-400 text-amber-500' : 'text-muted-foreground'} />
            </button>
          ))}
        </div>
      </fieldset>
      <label className="block">What worked well?<textarea name="working" rows={2} maxLength={2000} className={field} /></label>
      <label className="block">What could we improve?<textarea name="improve" rows={2} maxLength={2000} className={field} /></label>
      <label className="flex items-start gap-2 text-xs">
        <input type="checkbox" checked={allow} onChange={e => permit(e.target.checked)} />
        MECE may feature my words as a testimonial on its website.
      </label>
      {allow && <input name="name" placeholder="Display name (optional)" aria-label="Display name" maxLength={80} className={field} />}
      {failed && <p role="alert">We could not confirm your feedback. Please try again.</p>}
      <button disabled={sending} className="btn-primary rounded-lg px-4 py-2 text-sm disabled:opacity-60">
        {sending ? 'Sending...' : 'Send feedback'}
      </button>
    </form>
  );
}
