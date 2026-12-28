'use client';

import Link from 'next/link';
import { useState, useEffect } from 'react';
import { makeInvite, practiceAccess } from '@/app/actions/practice-access';

export function usePracticeAccess(caseId?: string) {
  const [access, set] = useState<Awaited<ReturnType<typeof practiceAccess>> | undefined>();
  useEffect(() => {
    let active = true;
    practiceAccess(caseId).then(value => { if (active) set(value); }).catch(() => { if (active) set(null); });
    return () => { active = false; };
  }, [caseId]);
  return access;
}

export function Friends() {
  const access = usePracticeAccess();
  const [url, setUrl] = useState('');
  const [message, say] = useState('');
  const preview = 'Want to practise a case with me on MECE? Sign up here and finish a full case to get one extra Learning start and 20% off your first Lite or Pro purchase. I can earn a start too.';
  if (!access) return null;
  return <section className="my-6 space-y-3 rounded-xl border border-border bg-card p-5 text-small">
    {access.friend_offer && <Link className="block font-semibold text-primary underline" href="/upgrade">You unlocked 20% off your first plan. See your prices</Link>}
    {access.waiting && <p>Invite accepted. Complete a full case with a reasoned recommendation to unlock your bonus and first-plan discount.</p>}
    <h2 className="text-h3 font-semibold">Invite a practice partner</h2>
    <p>When a new friend verifies their email and finishes a full case, you each earn one Learning start. They also get 20% off their first Lite or Pro purchase in India or the US.</p>
    <p className="text-muted-foreground">Earn up to two starts from invites. Free case limits still apply. Sizing and incomplete answers don&apos;t qualify. The invite contains no scores or answers.</p>
    <p className="font-medium">Free Learning starts left <strong>{access.remaining}</strong> &nbsp; / &nbsp; Bonuses earned <strong>{access.bonus}</strong></p>
    {!url ? <button type="button" className="font-semibold text-primary underline" onClick={async () => {
      const link = await makeInvite().catch(() => null);
      if (link) { setUrl(link); say(''); } else say('Invites require a verified student account. Please try again later.');
    }}>Preview my invite</button> : <>
      <blockquote className="rounded-lg bg-muted p-3">{preview}</blockquote>
      <input aria-label="Your invite link" readOnly className="w-full rounded border bg-background p-2" value={url} onFocus={e => e.target.select()} />
      <div className="flex gap-5 font-semibold text-primary">
        <button type="button" onClick={async () => {
          try { await navigator.clipboard.writeText(url); say('Link copied'); } catch { say('Select the link above to copy it.'); }
        }}>Copy link</button>
        {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && <button type="button" onClick={() => navigator.share({text: preview, url}).catch(() => {})}>Share invite</button>}
      </div>
    </>}
    <p role="status">{message}</p>
  </section>;
}

export function OfferNotice({ access }: { access: ReturnType<typeof usePracticeAccess> }) {
  if (access === null) return <p role="status" className="my-4 text-small">We could not check invite savings. Reload before paying if you accepted an invite.</p>;
  if (!access?.friend_offer && !access?.waiting) return null;
  return <div className="my-4 rounded-xl border border-border bg-card p-4 text-small">
    {access.friend_offer ? <>
      <strong>20% off your first Lite or Pro purchase</strong>
      <p>Applies once in INR or USD. Cannot be combined with a coupon. Opening checkout reserves your offer for that plan and period.</p>
      {access.plan && <p className="mt-2 font-semibold">Resume checkout by choosing {access.plan.split('/').join(' / ')}.</p>}
    </> : <Link className="underline" href="/practice">Finish a full case before buying to earn 20% off your first plan.</Link>}
  </div>;
}
