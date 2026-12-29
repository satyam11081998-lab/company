'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, ArrowUp, ChevronRight, Mail, MessageSquarePlus, X } from 'lucide-react';
import { track } from '@vercel/analytics';
import { FeedbackPanel } from '@/components/feedback/feedback-panel';
import FeedbackPrompt, { canRate } from '@/components/feedback-prompt';
import { guides, screenTopic, selectGuide, type IrisMarket, type Selection } from '@/lib/iris';
import IrisMark from '@/components/iris/iris-mark';

interface Props {
  firstName: string | null; path: string; market: IrisMarket; signedIn: boolean; tier?: string; completed: number;
  close: () => void; left: boolean;
}
type View = 'start' | 'answer' | 'asking' | 'feedback' | 'rating' | 'sent';
type Vote = 'yes' | 'no' | null;

function measure(event: string) {
  // No question, path, user identity, category, answer or report content in analytics.
  try { track('Iris ' + event); } catch { /* optional */ }
}

function noteIris(payload: Record<string, unknown>) {
  // Non-blocking product note via sendBeacon (never blocks UI or navigates away).
  // Server applies the same sensitive-data filter before storing or alerting.
  try {
    const body = JSON.stringify(payload);
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      navigator.sendBeacon('/api/iris/event', new Blob([body], { type: 'application/json' }));
    }
  } catch { /* optional */ }
}

export default function IrisPanel({ firstName, path, market, signedIn, tier, completed, close, left }: Props) {
  const book = guides({ market, signedIn, tier });
  const page = screenTopic(path);
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const pending = useRef<AbortController | null>(null);
  const [view, setView] = useState<View>('start');
  const [draft, setDraft] = useState('');
  const [choice, select] = useState<Selection | null>(null);
  const [vote, setVote] = useState<Vote>(null);
  const [rated, setRated] = useState(false);
  const topic = choice?.id ?? '';
  const answer = book[topic];
  const related = answer?.related;
  const report = view === 'feedback' || view === 'rating';
  const ask = view === 'start' || view === 'answer' || view === 'asking';

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    measure('opened');
    noteIris({ event_type: 'opened', market, page });
    return () => { pending.current?.abort(); pending.current = null; el.close(); };
  }, []);
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [view, topic]);

  function switchView(next: View) {
    pending.current?.abort();
    pending.current = null;
    setView(next);
    setVote(null);
    if (next === 'start') select(null);
    if (next === 'feedback') {
      measure('feedback opened');
      noteIris({ event_type: 'feedback_opened', market, page, topic: topic || undefined });
    }
  }
  function show(id: string) {
    select({ id, source: 'instant' });
    switchView('answer');
    measure('guide opened');
    noteIris({ event_type: 'guide_opened', market, page, topic: id });
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const asked = draft.trim();
    if (!asked || pending.current) return;
    const prevTopic = topic;
    const controller = new AbortController();
    pending.current = controller;
    setView('asking');
    setVote(null);
    const result = await selectGuide(asked, market, page, prevTopic, book, controller);
    if (pending.current !== controller) return;
    pending.current = null;
    select(result);
    setView('answer');
    setDraft('');
    measure(result.id === 'unknown' ? 'unmatched' : 'answered');
    // AI-routed questions are already recorded by backend /iris/help.
    // Capture instant/local questions here (skip 'private' so sensitive text never leaves browser).
    if (result.source === 'instant' || result.source === 'local') {
      noteIris({
        event_type: result.source === 'instant' ? 'instant_question' : 'question',
        market,
        page,
        previous: prevTopic || undefined,
        topic: result.id,
        source: result.source,
        unmatched: result.id === 'unknown',
        question: asked,
      });
    }
  }
  function sent() {
    if (view === 'rating') setRated(true);
    switchView('sent');
    measure('feedback sent');
    noteIris({ event_type: 'feedback_sent', market, page, topic: topic || undefined });
  }
  const suggestions = Array.from(new Set([
    page, ...(page === 'login' ? ['password'] : []), ...(page === 'manage' || page === 'plans' ? ['payment'] : []),
    'learning', signedIn ? 'history' : 'practice', 'plans', 'free',
  ])).filter(id => book[id]).slice(0, 4);
  const iconBtn = 'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/90 hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white';
  const action = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy-mid dark:bg-navy-mid dark:hover:bg-navy';
  const textLink = 'inline-flex items-center gap-2 rounded-md py-2 text-[13px] font-semibold text-foreground hover:text-primary focus-visible:ring-2 focus-visible:ring-primary';
  return (
    <dialog aria-label="Iris, MECE support" ref={dialog}
      onCancel={e => { e.preventDefault(); close(); }}
      onClick={e => { if (e.target === e.currentTarget) close(); }}
      className={'fixed inset-auto bottom-3 m-0 max-h-[calc(100dvh-24px)] w-[calc(100vw-24px)] max-w-[398px] overflow-hidden rounded-2xl border border-border bg-card p-0 text-left text-foreground shadow-2xl backdrop:bg-black/15 sm:bottom-6 sm:max-h-[calc(100dvh-48px)] ' +
        (left ? 'left-3 sm:left-6' : 'right-3 sm:right-6')}>
      <div className="flex max-h-[calc(100dvh-24px)] flex-col sm:max-h-[calc(100dvh-48px)]">
        <div className="flex shrink-0 items-center gap-2.5 bg-navy px-3 py-2.5 text-white">
          {view !== 'start' && (
            <button type="button" className={iconBtn} aria-label="Back to Iris" onClick={() => switchView('start')}>
              <ArrowLeft className="h-5 w-5" aria-hidden />
            </button>
          )}
          <IrisMark motion={view === 'asking' ? 'thinking' : draft.trim() && ask ? 'engaged' : 'idle'} />
          <div className="flex flex-1 flex-col gap-0.5">
            <h2 className="font-display text-xl font-bold leading-none text-white">Iris</h2>
            <span className="text-xs font-medium text-white/70">MECE support</span>
          </div>
          <button type="button" className={iconBtn} aria-label="Close Iris" onClick={close}>
            <X aria-hidden className="h-[18px] w-[18px]" />
          </button>
        </div>
        <div ref={body} className="min-h-0 overflow-y-auto overscroll-contain px-5 py-5">
          {view === 'start' && (
            <>
              <h3 className="break-words text-xl font-semibold tracking-tight">How can I help{firstName && <>, <bdi>{firstName}</bdi></>}?</h3>
              <p className="mt-1 text-sm leading-5 text-muted-foreground">Tell me what you want to do or where you got stuck.</p>
              <div className="mt-4 divide-y divide-border border-y border-border">
                {suggestions.map((id, i) => (
                  <button key={id} type="button" onClick={() => show(id)}
                    className="group flex min-h-11 w-full items-center justify-between gap-2 py-2 text-left text-sm font-medium hover:text-primary">
                    <span>{i === 0 && id === page && page !== 'about' ? 'Help with this page' : book[id].title}</span>
                    <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" />
                  </button>
                ))}
              </div>
            </>
          )}
          <div role="status" aria-live="polite">
            {view === 'asking' && <p className="py-4 text-sm">Let me check that for you...</p>}
            {view === 'answer' && (
              <>
                {choice?.source === 'local' && <p className="mb-2 text-xs font-semibold text-muted-foreground">Showing saved MECE help</p>}
                {choice?.source === 'private' && <p className="mb-2 text-xs text-muted-foreground">Need help with your account? Add a reply email when you send feedback.</p>}
                <h3 className="text-lg font-semibold leading-6">{answer?.title ?? 'I need a little more detail'}</h3>
                <p className="mt-2 text-sm leading-[1.6] text-foreground/85">
                  {answer?.body ?? 'I can help with MECE practice, accounts or payments. Try naming the page and the step that stopped working, or ask the team directly.'}
                </p>
              </>
            )}
            {view === 'sent' && <p className="py-4 text-base font-medium">Thank you. Your feedback has been sent to the MECE team.</p>}
          </div>
          {view === 'answer' && (
            <div className="mt-4 space-y-3">
              {!answer || answer.href === '#feedback' ? (
                <button className={action} onClick={() => switchView('feedback')}>{answer?.action || 'Write to the team'} <ArrowRight aria-hidden className="h-4 w-4" /></button>
              ) : answer.href.startsWith('mailto:') ? (
                <a className={action} href={answer.href} onClick={() => { measure('contact clicked'); noteIris({ event_type: 'contact_clicked', market, page, topic: topic || undefined }); }}>{answer.action} <Mail className="h-4 w-4" aria-hidden /></a>
              ) : (
                <Link href={answer.href} className={action} onClick={() => { measure('destination clicked'); noteIris({ event_type: 'destination_clicked', market, page, topic: topic || undefined }); close(); }}>
                  {answer.action} <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              )}
              {related && book[related] && (
                <div><button className={textLink} onClick={() => show(related)}>{book[related].title} <ChevronRight aria-hidden className="h-4 w-4" /></button></div>
              )}
              {answer && <div className="flex flex-wrap items-center gap-3 border-t border-border pt-2 text-xs text-muted-foreground">
                {vote === null ? <>Did this help?
                  <button className={textLink} onClick={() => { setVote('yes'); measure('helpful'); noteIris({ event_type: 'vote', helpful: true, market, page, topic: topic || undefined }); }}>Yes</button>
                  <button className={textLink} onClick={() => { setVote('no'); measure('unresolved'); noteIris({ event_type: 'vote', helpful: false, market, page, topic: topic || undefined }); }}>No</button>
                </> : vote === 'yes' ? <p role="status">Thanks for letting me know.</p> :
                  <p role="status">For personal help, email <a className="underline" href="mailto:team@mece.in">team@mece.in</a> or send feedback below.</p>}
              </div>}
            </div>
          )}
          {report && (
            <>
              <h3 className="mb-3 text-lg font-semibold">{view === 'feedback' ? 'Send feedback' : 'Rate your practice'}</h3>
              {view === 'feedback' ? (
                <>
                  {signedIn && !rated && canRate(completed) &&
                    <button onClick={() => switchView('rating')} className={textLink}>Rate your practice <ChevronRight aria-hidden className="h-4 w-4" /></button>}
                  <FeedbackPanel open embedded onClose={() => switchView('start')} onSent={sent}
                    defaultCategory={topic === 'issue' || topic === 'microphone' ? 'bug' : 'general'} context={{ referrer: 'iris' }} />
                </>
              ) : <FeedbackPrompt onSent={sent} />}
            </>
          )}
          {view === 'sent' && <button type="button" className={action} onClick={close}>Done</button>}
        </div>
        {ask && <div className="shrink-0 px-5 pb-2">
          <form onSubmit={submit} className="flex items-center gap-2 rounded-xl border border-border bg-background p-1.5 pl-3 focus-within:border-primary">
            <input aria-label="Ask about MECE" type="text" autoComplete="off" maxLength={350} value={draft}
              placeholder={view === 'answer' ? 'Ask a follow-up' : 'Type your question'}
              readOnly={view === 'asking'} onChange={e => setDraft(e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm" />
            <button aria-label="Ask Iris" type="submit" disabled={!draft.trim() || view === 'asking'}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground disabled:bg-muted disabled:text-muted-foreground">
              <ArrowUp aria-hidden className="h-5 w-5" />
            </button>
          </form>
        </div>}
        {view !== 'sent' && <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-2 border-t border-border bg-muted/40 px-5 py-2">
          {!report && <button className={textLink} onClick={() => switchView('feedback')}>
            <MessageSquarePlus aria-hidden className="h-4 w-4 text-primary" /> Send feedback
          </button>}
          <a href="mailto:team@mece.in" className={textLink} onClick={() => { measure('contact clicked'); noteIris({ event_type: 'contact_clicked', market, page, topic: topic || undefined }); }}>
            <Mail aria-hidden className="h-4 w-4" />{report ? 'team@mece.in' : 'Email team'}
          </a>
        </div>}
      </div>
    </dialog>
  );
}
