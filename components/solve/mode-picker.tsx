'use client';

import Link from 'next/link';
import { usePracticeAccess } from '@/components/practice-offer';
import { memo } from 'react';
import { Check, X } from 'lucide-react';
import type { AttemptMode } from '@/lib/interview-api';

/**
 * The choice that opens a case: Interview or Learning mode (internally still `whiteboard`).
 *
 * Shown before the attempt is created, because the mode is immutable once it exists
 * (migration 0076) — a candidate must not be able to take the help and then claim the
 * rank. One tap, every time: the two runs behave so differently that an invisible
 * remembered setting would leave people unsure which room they are in, which is worse
 * than a tap.
 *
 * DESIGN CONTRACT (docs/CASEBOOK_DESIGN_CONTRACT.md):
 *   §B  declared type classes only; headings at full strength, no opacity.
 *   §C  semantic tokens only — no raw hex. Cardinal red appears exactly once, as the
 *       heading keyword emphasis §E permits. The cards themselves carry no accent: the
 *       two options are peers and colouring one would read as a recommendation.
 *   §C  equal-width columns.
 *   §D  no left-accent borders.
 */

export interface ModePickerProps {
  caseTitle: string;
  caseId: string;
  brief: string;
  tier: string;
  guest: boolean;
  onChoose: (mode: AttemptMode) => void;
  busy?: boolean;
}

interface Row {
  yes: boolean;
  text: string;
}

const INTERVIEW: Row[] = [
  { yes: true, text: 'Defend your assumptions under follow-up questions' },
  { yes: true, text: 'Get a score and a detailed review' },
  { yes: false, text: 'No coaching during the interview' },
];

const WHITEBOARD: Row[] = [
  { yes: true, text: 'Get hints and see your reasoning take shape on a map' },
  { yes: true, text: 'Compare your wording with a stronger answer' },
  { yes: false, text: 'No score, points or ranking' },
];

function Option({
  name, blurb, rows, cta, onPick, busy,
}: {
  name: string;
  blurb: string;
  rows: Row[];
  cta: string;
  onPick: () => void;
  busy?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={busy}
      className="group flex w-full flex-col rounded-xl border border-border bg-card p-5 text-left transition-colors hover:bg-muted/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 sm:p-6"
    >
      <h2 className="text-h3 font-semibold text-foreground">{name}</h2>
      <p className="mt-1.5 text-small leading-relaxed text-muted-foreground">{blurb}</p>

      <ul className="mt-4 flex-1 space-y-2">
        {rows.map((r) => (
          <li key={r.text} className="flex gap-2">
            {/* Monochrome by contract: a yes and a no are told apart by the glyph and by
                full-strength vs muted text, never by green and red. */}
            {r.yes ? (
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground" aria-hidden />
            ) : (
              <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
            )}
            <span className={`text-small leading-snug ${r.yes ? 'text-foreground' : 'text-muted-foreground'}`}>
              {r.text}
            </span>
          </li>
        ))}
      </ul>

      <span className="mt-5 inline-flex items-center justify-center rounded-md border border-border bg-background px-4 py-2 text-small font-semibold text-foreground transition-colors group-hover:bg-card">
        {cta}
      </span>
    </button>
  );
}

function ModePickerImpl({ caseTitle, caseId, brief, tier, guest, onChoose, busy }: ModePickerProps) {
  const access = usePracticeAccess(caseId);
  const free = tier === 'free';
  const capped = free && access?.remaining === 0 && !access.resume;
  const quota = tier === 'pro' ? 20 : free ? 7 : 12;
  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-10 sm:py-14">
      <p className="text-micro font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        {caseTitle}
      </p>
      <h1 className="mt-2 text-h2 font-semibold tracking-tight text-foreground">
        How do you want to <span className="text-primary">run this one</span>?
      </h1>
      <p className="mt-3 max-w-xl text-body text-muted-foreground">
        Your mode stays fixed for this attempt. Only your first scored Interview on this question earns points.
      </p>
      <details className="mt-4 rounded-lg border border-border bg-card p-4 text-small">
        <summary className="cursor-pointer font-semibold">Read the brief and practice limits</summary>
        <p className="my-3 whitespace-pre-line">{brief}</p>
        <p>{quota} clarifying questions on a new attempt. Multiple questions in one message can count separately. After that, state your assumptions. The conversation holds up to {guest ? 40 : 200} messages including replies.</p>
      </details>

      {/* Equal-width columns (§C). */}
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Option
          name="Interview"
          blurb="Test yourself under interview conditions."
          rows={INTERVIEW}
          cta={busy ? 'Starting…' : 'Start the interview'}
          onPick={() => onChoose('interview')}
          busy={busy}
        />
        {capped ? <div className="rounded-xl border border-border bg-card p-6">
          <h2 className="text-h3 font-semibold">Keep practising with guidance</h2>
          <p className="my-3 text-small">You have used your free Learning starts. Interview is still available within your usual limits.</p>
          <p className="mb-4 text-small">Lite adds guided practice and unlimited retries. Pro unlocks the full case bank and worked case figures.</p>
          <Link className="inline-block rounded-lg bg-primary px-4 py-2 font-semibold text-white" href={guest ? '/signup' : '/upgrade'}>{guest ? 'Create an account' : 'Compare Lite and Pro'}</Link>
          {!guest && <Link className="mt-4 block text-small font-semibold underline" href="/profile">Earn a start with a friend</Link>}
        </div> : <Option
          name="Learning mode"
          blurb={access?.resume ? 'Continue your saved attempt without using another start.' : free
            ? access ? access.remaining + ' free Learning start' + (access.remaining === 1 ? '' : 's') + ' left across cases and sizing.' : 'Two lifetime starts within Free access, plus earned bonuses.'
            : 'Included with your plan on every available question.'}
          rows={WHITEBOARD}
          cta={busy ? 'Starting…' : access?.resume ? 'Resume Learning' : 'Start learning mode'}
          onPick={() => onChoose('whiteboard')}
          busy={busy || (free && access === undefined)}
        />}
      </div>
      <p className="mt-6 text-small text-muted-foreground">
        {free ? 'Free includes two lifetime Learning starts within your case and sizing allowance. Starting uses one, even if you leave early. Resuming is free.' : 'Try Learning first, then return for an Interview to test what stuck.'}
      </p>
    </div>
  );
}

export const ModePicker = memo(ModePickerImpl);
export default ModePicker;
