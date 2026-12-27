'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft, ArrowRight, AlertTriangle, Check, MessageSquare, Target,
  TrendingDown, Route, Lightbulb, FileText, Gauge, Lock, GitBranch,
} from 'lucide-react';
import { marks, ScoreRadar, PointsBridge, DimensionBars, type RadarDatum, type BridgeStep, type DimBar } from './charts/primitives';
import CaseVisuals from './charts/case-visuals';
import type { CaseVisual } from '@/lib/results/visuals';

// Keep the review, its supporting evidence and the worked solution in one place.
export interface DeckSection {
  id: string;
  label: string;
  icon: React.ReactNode;
  render: () => React.ReactNode;
}

export interface ResultsDeckProps {
  score: number;
  scale: number;
  summary: string;
  caseTitle: string | null;
  caseType: string | null;
  notScored: boolean;
  /**
   * false = this came from a Whiteboard run. It is scored for feedback, but the number
   * is never shown: no ring, no band, no marks, no percentile (owner, 2026-10-29).
   * Optional so a results page that predates migration 0076 renders exactly as before.
   */
  ranked?: boolean;
  reasoning?: React.ReactNode;
  mapSteps?: number;
  focus?: { strength: string; gap: string };
  validityReason?: string | null;
  radar: RadarDatum[];
  bars: DimBar[];
  bridge: BridgeStep[];
  dimensionNotes: Array<{ label: string; evidence?: string; gap?: string; toImprove?: string }>;
  redFlags: string[];
  strengths: string[];
  improvements: string[];
  visuals: CaseVisual[];
  /** The KIND of each figure being withheld from a non-Pro viewer — never the
   *  model's own title or caption, which can contain the answer. The figures
   *  themselves are not sent to the client at all for these users; see the note
   *  in app/(app)/results/[id]/page.tsx. Empty when nothing is locked. */
  lockedFigureKinds?: CaseVisual['kind'][];
  topCandidate?: {
    title?: string;
    walkthrough?: string;
    frameworks?: string[];
    flow?: Array<{ step?: string; move?: string; framework?: string }>;
  };
  thirdAngle?: { title?: string; body?: string; insight?: string };
  yourLine?: {
    title?: string;
    exchanges?: Array<{ turnId?: string; turn?: number; you_asked?: string; interviewer_said?: string; stronger_version?: string; why?: string }>;
  };
  finalRecommendation: string | null;
  attemptId: string | null;
  modelAnswer?: string | null;
  /** The case author's own worked solution, revealed after submitting. */
  workedSolution?: string | null;
  /** Guesstimate arithmetic backstop — deterministic checks on the candidate's
   *  own calculation chain. Only present on guesstimate rubrics. */
  backstop?: {
    findings?: Array<{ kind: string; label: string; message: string }>;
    summary?: string;
    notChecked?: string;
  } | null;
}

/**
 * Our OWN words for each figure kind, used on the lock screen.
 *
 * Deliberately not the model's title or caption: those are generated from the
 * case and can contain the very numbers being withheld. These six strings are
 * written here, in the repo, and can never leak anything.
 */
const FIGURE_KIND_LABEL: Record<CaseVisual['kind'], { title: string; blurb: string }> = {
  waterfall: { title: 'A profit bridge', blurb: "Where this case's money actually goes, step by step, from revenue to profit." },
  quadrant: { title: 'A 2x2 of the levers', blurb: 'Every option the case allows, plotted on impact against how controllable it is.' },
  tree: { title: 'The driver tree', blurb: 'The decomposition a strong answer would have built, taken down to real numbers.' },
  funnel: { title: 'The funnel', blurb: 'The top-down narrowing behind the estimate, stage by stage.' },
  bar: { title: 'A segment comparison', blurb: 'Where the total actually comes from, once the segments are multiplied out.' },
  line: { title: 'The trend', blurb: "The series the case supplies, and what it does over time." },
};

/* ── Small building blocks ────────────────────────────────────────── */

function PanelHeading({ eyebrow, title, blurb }: { eyebrow: string; title: string; blurb?: string }) {
  return (
    <header className="mb-6">
      <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">{eyebrow}</p>
      <h2 className="mt-1.5 text-xl font-bold tracking-tight text-foreground sm:text-2xl">{title}</h2>
      {blurb && <p className="mt-2 max-w-2xl text-body leading-relaxed text-muted-foreground">{blurb}</p>}
    </header>
  );
}

function Shortcut({title, detail, icon, onClick}: {
  title: string; detail: string; icon: React.ReactNode; onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick}
      className="group flex min-w-0 items-center gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-primary/50 focus-visible:outline-primary sm:p-4">
      <span className="shrink-0 text-primary">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold text-foreground group-hover:text-primary">{title}</span>
        <span className="mt-0.5 block text-small leading-snug text-muted-foreground">{detail}</span>
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 text-primary" />
    </button>
  );
}

function band(score: number): { label: string; tone: string } {
  if (score >= 80) return { label: 'Interview-ready', tone: 'text-viz-good' };
  if (score >= 65) return { label: 'Close to interview-ready', tone: 'text-viz-4' };
  if (score >= 45) return { label: 'Developing', tone: 'text-viz-4' };
  return { label: 'Needs rebuilding', tone: 'text-viz-critical' };
}

/* ── The deck ─────────────────────────────────────────────────────── */

export default function ResultsDeck(p: ResultsDeckProps) {
  const [selected, setSelected] = useState('verdict');
  const [openedReview, setOpenedReview] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const select = useCallback((id: string) => {
    if (id === 'review') setOpenedReview(true);
    setSelected(id);
  }, []);
  const go = useCallback((id: string, focus: 'panel' | 'tab' | 'select' = 'panel') => {
    select(id);
    window.history.replaceState(window.history.state, '', '#' + id);
    window.requestAnimationFrame(() => {
      if (focus !== 'select') {
        document.getElementById(focus + '-' + id)?.focus({preventScroll:true});
      }
      if (container.current && container.current.getBoundingClientRect().top < 80) {
        container.current.scrollIntoView({block:'start'});
      }
    });
  }, [select]);

  const sections = useMemo<DeckSection[]>(() => {
    const out: DeckSection[] = [];
    const ranked = p.ranked !== false;
    const scored = ranked && !p.notScored;
    const verdict = band(p.score);
    const tc = p.topCandidate;
    const hasTc = !!(tc?.walkthrough || tc?.flow?.length || p.modelAnswer || p.workedSolution);
    const diagnosis = ranked ? 'Where marks went' : 'What to improve';
    const hasDiagnosis = !p.notScored && (ranked || !!(p.dimensionNotes.length || p.improvements.length));
    const losses = scored ? [...p.bridge].filter(b => b.lost > 0).sort((a,b) => b.lost - a.lost) : [];
    const cost = losses[0];
    const adjustment = Number((p.scale - p.score - losses.reduce((sum,b) => sum+b.lost,0)).toFixed(2));
    const best = [...p.bars].filter(b => b.available > 0).sort((a,b) => b.earned / b.available - a.earned / a.available);
    const strength = ranked ? (best.length > 1 && best[0].earned / best[0].available >
      best[best.length-1].earned / best[best.length-1].available ? best[0].label : null) : p.focus?.strength;
    const perfect = p.score === p.scale && !cost;
    const diagnosisDetail = !ranked ? (p.focus?.gap ? 'Start with ' + p.focus.gap : 'Find a step to practise')
      : cost ? cost.label + ' cost ' + marks(cost.lost)
      : perfect ? 'Full marks on this attempt' : 'See your scoring details';
    const reasoningDetail = !p.mapSteps ? 'Revisit a turn and try it again'
      : p.mapSteps > 1 ? 'Replay your map and test a change' : 'Try a change on a copy of your map';

    out.push({
      id: 'verdict', label: ranked ? 'Verdict' : 'Review', icon: <Gauge className="h-4 w-4" />,
      render: () => (
        <div>
          <PanelHeading eyebrow={ranked ? 'Interview mode' : 'Learning completed'} title={p.caseTitle ?? 'Your attempt'} />
          {(p.reasoning || hasDiagnosis) && (
            <div className={'mb-6 grid gap-3' + (p.reasoning && hasDiagnosis ? ' sm:grid-cols-2' : '')}>
              {p.reasoning && <Shortcut title="Review your reasoning" detail={reasoningDetail}
                icon={<GitBranch className="h-5 w-5" />} onClick={() => go('review')} />}
              {hasDiagnosis && <Shortcut title={diagnosis} detail={diagnosisDetail}
                icon={ranked ? <TrendingDown className="h-5 w-5" /> : <Target className="h-5 w-5" />} onClick={() => go('gaps')} />}
            </div>
          )}
          {(p.yourLine?.exchanges?.length || hasTc) ? (
            <div className="-mt-3 mb-4 flex flex-wrap items-center gap-x-5 lg:hidden">
              {!!p.yourLine?.exchanges?.length && <button type="button" onClick={() => go('line')}
                className="inline-flex min-h-11 items-center gap-1 text-small font-semibold text-primary">Your line <ArrowRight className="h-4 w-4" /></button>}
              {hasTc && <button type="button" onClick={() => go('top')}
                className="inline-flex min-h-11 items-center gap-1 text-small font-semibold text-primary">A stronger line <ArrowRight className="h-4 w-4" /></button>}
            </div>
          ) : null}
          <div className={scored ? 'grid items-center gap-6 md:grid-cols-[auto,minmax(0,1fr)]' : 'grid gap-4'}>
            {scored && (
              <div className="flex flex-col items-center">
                <div className="score-ring score-ring-lg" style={{ '--progress': p.score } as React.CSSProperties}>
                  <p className="text-6xl font-bold tracking-tighter text-primary">
                    {p.score}
                    <span className="ml-1 text-base font-normal tracking-normal text-muted-foreground">/{p.scale}</span>
                  </p>
                </div>
                <p className={`mt-3 text-small font-semibold ${verdict.tone}`}>{verdict.label}</p>
              </div>
            )}
            <div>
              {!ranked && <p className="mb-4 text-small leading-relaxed text-muted-foreground">
                Learning mode is unscored. Choose Interview mode next time for a score and a breakdown of marks.
              </p>}
              <p className="text-body leading-relaxed text-foreground/85">{p.summary}</p>
              {p.notScored && (
                <div className="mt-4 flex gap-3 rounded-xl border border-viz-4/40 bg-viz-4/5 p-4">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-viz-4" />
                  <div>
                    <p className="text-body font-semibold text-foreground">There was too little case evidence for a full review</p>
                    {p.validityReason && <p className="mt-1 text-small text-muted-foreground">{p.validityReason}</p>}
                  </div>
                </div>
              )}
              {!p.notScored && (strength || (scored && p.redFlags.length > 0)) && (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-small">
                  {strength && <p><span className="text-muted-foreground">Strongest area </span><strong>{strength}</strong></p>}
                  {scored && p.redFlags.length > 0 && <button type="button" className="font-semibold text-primary hover:underline"
                    onClick={() => go('scorecard')}>Review {p.redFlags.length} red {p.redFlags.length === 1 ? 'flag' : 'flags'}</button>}
                </div>
              )}
            </div>
          </div>
        </div>
      ),
    });

    if (p.reasoning) {
      out.push({id:'review', label:'Review your reasoning', icon:<GitBranch className="h-4 w-4" />, render:() => p.reasoning});
    }

    if (scored && (p.radar.length >= 3 || p.redFlags.length > 0)) {
      out.push({
        id: 'scorecard', label: 'Scorecard', icon: <Target className="h-4 w-4" />,
        render: () => (
          <div>
            <PanelHeading eyebrow="Scorecard" title="The shape of this attempt"
              blurb={p.radar.length >= 3 ? 'Compare your performance across skills. The dashed ring shows the benchmark for a strong answer.' : 'Only the written feedback is available for this attempt.'} />
            {p.radar.length >= 3 && <div className="grid gap-6 lg:grid-cols-[minmax(0,300px),minmax(0,1fr)] lg:items-center">
              <ScoreRadar data={p.radar} />
              <div>
                <DimensionBars data={p.bars} />
              </div>
            </div>}
            {p.redFlags.length > 0 && (
              <div className="mt-6 rounded-xl border border-viz-4/40 bg-viz-4/5 p-4">
                <p className="text-small font-semibold uppercase tracking-wide text-viz-4">Red flags</p>
                <ul className="mt-2 space-y-1.5">
                  {p.redFlags.map((f, i) => (
                    <li key={i} className="flex gap-2 text-small text-foreground/80">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-viz-4" />{f}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ),
      });
    }

    if (hasDiagnosis) {
      const notes = [...p.dimensionNotes];
      const loss = (label:string) => losses.find(b => b.label === label)?.lost ?? 0;
      if (ranked) notes.sort((a,b) => loss(b.label) - loss(a.label));
      const explain = !ranked ? 'Use the feedback from your answer to choose one change for your next attempt.'
        : perfect ? 'You earned full marks on this attempt.'
        : !p.bridge.length ? 'A breakdown by skill was not recorded for this attempt.'
        : cost ? 'The biggest loss comes first. Check the evidence and try the suggested change.'
        : 'The final score includes an adjustment outside the individual skills.';
      out.push({
        id: 'gaps', label: diagnosis, icon: ranked ? <TrendingDown className="h-4 w-4" /> : <Target className="h-4 w-4" />,
        render: () => (
            <div>
              <PanelHeading eyebrow={ranked ? 'Interview mode' : 'Learning mode'} title={diagnosis} blurb={explain} />
              {scored && p.bridge.length > 0 && !perfect && (
                <div className="mb-5">
                  <div className="hidden sm:block"><PointsBridge steps={p.bridge} total={p.scale} finalScore={p.score} /></div>
                  <dl className="divide-y divide-border rounded-lg border border-border px-3 text-small sm:hidden">
                    {losses.map(s => <div key={s.label} className="flex justify-between gap-3 py-2">
                      <dt>{s.label}</dt><dd className="shrink-0 font-semibold">{marks(s.lost)} lost</dd>
                    </div>)}
                    {adjustment !== 0 && <div className="flex justify-between gap-3 py-2">
                      <dt>{Math.abs(adjustment) <= 0.5 ? 'Rounding' : adjustment > 0 ? 'Adjustment' : 'Credit'}</dt>
                      <dd>{adjustment > 0 ? '-' : '+'}{marks(Math.abs(adjustment))}</dd>
                    </div>}
                    <div className="flex justify-between gap-3 py-2 font-semibold"><dt>Final score</dt><dd>{p.score}/{p.scale}</dd></div>
                  </dl>
                </div>
              )}
              {notes.map((d,i) => (
                <article key={d.label} className="border-t border-border py-4 first:border-t-0">
                  <h3 className="flex flex-wrap items-baseline justify-between gap-2 text-body font-semibold">
                    {d.label}
                    {loss(d.label) > 0 && <span className="text-small text-muted-foreground">{marks(loss(d.label))} lost</span>}
                  </h3>
                  {d.evidence && <p className="mt-2 text-small leading-relaxed text-muted-foreground">{d.evidence}</p>}
                  {d.gap && <p className="mt-2 text-small leading-relaxed text-foreground">{d.gap}</p>}
                  {d.toImprove && <p className="mt-2 text-small leading-relaxed text-foreground">
                    <span className="block font-semibold text-primary">Next time</span>{d.toImprove}</p>}
                  {i === 0 && p.reasoning && <button type="button" onClick={() => go('review')}
                    className="mt-3 inline-flex items-center gap-1.5 text-small font-semibold text-primary hover:underline">
                    Try a change in your reasoning <ArrowRight className="h-4 w-4" />
                  </button>}
                </article>
              ))}
              {!notes.length && p.improvements.length > 0 &&
                <ul className="list-disc space-y-2 pl-5 text-body">{p.improvements.map((item,i) => <li key={i}>{item}</li>)}</ul>}
              {scored && p.backstop && (p.backstop.summary || (p.backstop.findings?.length ?? 0) > 0) && (
                <div className="mt-6 rounded-xl border border-border bg-card p-5">
                  <p className="text-small font-semibold uppercase tracking-wide text-muted-foreground">Arithmetic check</p>
                  {p.backstop.summary && <p className="mt-2 text-small leading-relaxed text-foreground/80">{p.backstop.summary}</p>}
                  {(p.backstop.findings?.length ?? 0) > 0 && (
                    <ul className="mt-3 space-y-2">
                      {p.backstop.findings!.map((f, i) => (
                        <li key={i} className="flex gap-2 text-small leading-relaxed text-foreground/80">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-viz-4" />
                          <span><span className="font-medium">{f.label}: </span>{f.message}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {p.backstop.notChecked && <p className="mt-3 text-[11px] text-muted-foreground">{p.backstop.notChecked}</p>}
                </div>
              )}
            </div>
        ),
      });
    }

    // Case figures. Free/Lite get the panel with the figures WITHHELD —
    // titles and captions only, which say what is behind the lock without
    // being an answer. The figures themselves never reach this component for
    // those users, so there is nothing here to un-hide.
    const locked = (p.lockedFigureKinds?.length ?? 0) > 0;
    if (p.visuals.length > 0 || locked) {
      out.push({
        id: 'figures', label: 'The numbers', icon: <MessageSquare className="h-4 w-4" />,
        render: () => (
          <div>
            <PanelHeading eyebrow="The case in numbers" title="What the economics actually said"
              blurb="The structure a strong answer would have built, drawn from this case's own figures." />
            {locked ? (
              <div>
                <div className="space-y-3">
                  {p.lockedFigureKinds!.map((k, i) => (
                    <div key={i} className="flex items-start gap-3 rounded-xl border border-dashed border-border bg-card p-5">
                      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                      <div>
                        <p className="text-body font-semibold text-foreground">{FIGURE_KIND_LABEL[k].title}</p>
                        <p className="mt-1 text-small leading-relaxed text-muted-foreground">{FIGURE_KIND_LABEL[k].blurb}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-5 rounded-xl border border-primary/25 bg-primary/[0.04] p-5">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">Pro</p>
                  <p className="mt-2 text-body leading-relaxed text-foreground/85">
                    {p.lockedFigureKinds!.length === 1 ? 'This figure is' : `These ${p.lockedFigureKinds!.length} figures are`}{' '}
                    a worked example using the case figures. Your own feedback stays free.</p>
                  <Link href="/upgrade?src=results-figures"
                    className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-small font-semibold text-white transition-colors hover:bg-primary-hover">
                    See Pro <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            ) : (
              <CaseVisuals visuals={p.visuals} />
            )}
          </div>
        ),
      });
    }

    // 5 · Your own line, tightened — the single most actionable panel, because
    // it quotes what the candidate actually said and shows the stronger phrasing
    // of that exact turn rather than a generic ideal answer.
    if (p.yourLine?.exchanges && p.yourLine.exchanges.length > 0) {
      out.push({
        id: 'line', label: 'Your line', icon: <MessageSquare className="h-4 w-4" />,
        render: () => (
          <div>
            <PanelHeading eyebrow="Your line, tightened" title={p.yourLine?.title || 'The same points, said better'}
              blurb="Compare your original words with one possible follow-up." />
            <div className="space-y-4">
              {p.yourLine!.exchanges!.map((ex, i) => (
                <article key={i} className="rounded-xl border border-border bg-card p-4 sm:p-5">
                  {ex.turnId && p.attemptId && <Link className="mb-3 inline-block text-small font-semibold text-primary hover:underline"
                    href={'/history/' + p.attemptId + '#turn-' + ex.turnId}>See turn {ex.turn} in context</Link>}
                  <div className={'grid gap-4' + (ex.stronger_version ? ' sm:grid-cols-2' : '')}>
                    <div>
                      <h3 className="text-small font-semibold">Your line</h3>
                      <p className="mt-1 text-body leading-relaxed">{ex.you_asked}</p>
                      {ex.interviewer_said && ex.interviewer_said !== '—' && (
                        <p className="mt-3 text-small leading-relaxed text-muted-foreground">
                          <span className="block font-medium">Interviewer</span>{ex.interviewer_said}
                        </p>
                      )}
                    </div>
                    {ex.stronger_version && (
                      <div className="rounded-lg bg-viz-good/[0.06] p-3">
                        <h3 className="text-small font-semibold text-viz-good">Try saying this</h3>
                        <p className="mt-1 text-body leading-relaxed">{ex.stronger_version}</p>
                      </div>
                    )}
                  </div>
                  {ex.why && <p className="mt-4 border-t border-border pt-3 text-small leading-relaxed text-muted-foreground">
                    <span className="block font-semibold text-foreground">Why this helps</span>{ex.why}</p>}
                </article>
              ))}
            </div>
          </div>
        ),
      });
    }

    // 6 · The better line
    if (hasTc) {
      out.push({
        id: 'top', label: 'A stronger line', icon: <Route className="h-4 w-4" />,
        render: () => (
          <div>
            <PanelHeading eyebrow="A stronger line" title={tc?.title || 'How a top candidate solves this'}
              blurb="Follow the steps and look for the first decision you would make differently." />
            {tc?.flow && tc.flow.length > 0 && (
              <ol className="relative space-y-3 border-l-2 border-border pl-6">
                {tc.flow.map((f, i) => (
                  <li key={i} className="relative">
                    <span className="absolute -left-[31px] flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-white">{i + 1}</span>
                    <div className="rounded-xl border border-border bg-card p-4">
                      {f.step && <p className="text-small font-semibold text-foreground">{f.step}</p>}
                      {f.move && <p className="mt-1 text-small leading-relaxed text-muted-foreground">{f.move}</p>}
                      {f.framework && (
                        <span className="mt-2 inline-block rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">{f.framework}</span>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
            {tc?.walkthrough && (
              <p className="mt-5 whitespace-pre-line text-body leading-relaxed text-foreground/85">{tc.walkthrough}</p>
            )}
            {tc?.frameworks && tc.frameworks.length > 0 && (
              <div className="mt-5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Frameworks in play</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {tc.frameworks.map((fw, i) => (
                    <span key={i} className="rounded-full border border-border bg-card px-3 py-1 text-small text-foreground/80">{fw}</span>
                  ))}
                </div>
              </div>
            )}
            {p.modelAnswer && (
              <div className="mt-6 rounded-xl border border-primary/20 bg-primary/[0.04] p-5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">How a top candidate would approach this</p>
                <p className="mt-2 whitespace-pre-line text-body leading-relaxed text-foreground/85">{p.modelAnswer}</p>
              </div>
            )}
            {p.workedSolution && (
              <div className="mt-5 rounded-xl border border-border bg-card p-5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">The worked solution</p>
                <p className="mt-2 whitespace-pre-line text-body leading-relaxed text-foreground/85">{p.workedSolution}</p>
              </div>
            )}
          </div>
        ),
      });
    }

    // 7 · The other angle
    if (p.thirdAngle?.body) {
      out.push({
        id: 'third', label: 'The other angle', icon: <Lightbulb className="h-4 w-4" />,
        render: () => (
          <div>
            <PanelHeading eyebrow="The other angle" title={p.thirdAngle?.title || 'A different road through the same case'}
              blurb="Most cases have more than one defensible structure. This is the one you did not take." />
            <p className="whitespace-pre-line text-body leading-relaxed text-foreground/85">{p.thirdAngle?.body}</p>
            {p.thirdAngle?.insight && (
              <div className="mt-5 rounded-xl border border-primary/20 bg-primary/[0.04] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">The insight</p>
                <p className="mt-1.5 text-body leading-relaxed text-foreground/85">{p.thirdAngle.insight}</p>
              </div>
            )}
          </div>
        ),
      });
    }

    // 8 · Your own words
    out.push({
      id: 'yours', label: 'Your answer', icon: <FileText className="h-4 w-4" />,
      render: () => (
        <div>
          <PanelHeading eyebrow="Your answer" title="What you actually said" />
          <div className="grid gap-5 md:grid-cols-2">
            <div className="rounded-xl border border-viz-good/30 bg-viz-good/[0.05] p-5">
              <p className="text-small font-semibold uppercase tracking-wide text-viz-good">What worked</p>
              <ul className="mt-3 space-y-2">
                {p.strengths.length === 0 && <li className="text-small text-muted-foreground">No highlights recorded.</li>}
                {p.strengths.map((s, i) => (
                  <li key={i} className="flex gap-2 text-small leading-relaxed text-foreground/80">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-viz-good" />{s}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-primary/25 bg-primary/[0.04] p-5">
              <p className="text-small font-semibold uppercase tracking-wide text-primary">Do differently</p>
              <ul className="mt-3 space-y-2">
                {p.improvements.length === 0 && <li className="text-small text-muted-foreground">No suggestions recorded.</li>}
                {p.improvements.map((s, i) => (
                  <li key={i} className="flex gap-2 text-small leading-relaxed text-foreground/80">
                    <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />{s}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          {p.finalRecommendation && (
            <div className="mt-5 rounded-xl border border-border bg-card p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Your closing recommendation</p>
              <p className="mt-2 whitespace-pre-line text-body leading-relaxed text-foreground/85">{p.finalRecommendation}</p>
            </div>
          )}
          {p.attemptId && (
            <Link href={`/history/${p.attemptId}`}
              className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-small font-medium text-foreground transition-colors hover:bg-muted">
              <MessageSquare className="h-4 w-4" /> Read the whole conversation
            </Link>
          )}
        </div>
      ),
    });

    const order = ['verdict','review','gaps','scorecard','line','top','figures','third','yours'];
    return out.sort((a,b) => order.indexOf(a.id) - order.indexOf(b.id));
  }, [p, go]);

  const active = Math.max(0,sections.findIndex(s => s.id === selected));
  const current = sections[active];
  const count = sections.length;
  const ids = sections.map(s => s.id).join(',');
  useEffect(() => {
    function readHash() {
      const id = window.location.hash.slice(1);
      select(ids.split(',').includes(id) ? id : 'verdict');
    }
    readHash();
    window.addEventListener('hashchange', readHash);
    return () => window.removeEventListener('hashchange', readHash);
  }, [ids, select]);

  return (
    <div ref={container} className="grid min-w-0 scroll-mt-24 gap-3 lg:grid-cols-[228px,minmax(0,1fr)] lg:items-start lg:gap-6">
      <nav role="tablist" aria-label="Review sections" aria-orientation="vertical"
        className="hidden gap-1 lg:sticky lg:top-24 lg:flex lg:max-h-[calc(100dvh-7rem)] lg:flex-col lg:overflow-y-auto"
        onKeyDown={e => {
          const next = e.key === 'Home' ? 0 : e.key === 'End' ? count - 1 :
            ['ArrowRight','ArrowDown'].includes(e.key) ? (active+1)%count :
            ['ArrowLeft','ArrowUp'].includes(e.key) ? (active+count-1)%count : null;
          if (next === null || e.altKey || e.metaKey || e.ctrlKey) return;
          e.preventDefault();
          go(sections[next].id,'tab');
        }}>
        {sections.map((s,i) => (
          <button key={s.id} type="button" role="tab" id={'tab-'+s.id} tabIndex={active === i ? 0 : -1}
            aria-selected={active === i} aria-controls={'panel-'+s.id} onClick={() => go(s.id,'tab')}
            className={'flex w-full items-center gap-2 rounded-lg px-3 py-3 text-left text-small font-medium transition-colors ' +
              (active === i ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-card hover:text-foreground')}>
            <span className="shrink-0">{s.icon}</span>{s.label}
          </button>
        ))}
      </nav>

      <label className="flex min-w-0 items-center gap-3 text-small font-medium lg:hidden">
        <span className="sr-only">Review section</span>
        <select value={current.id} onChange={e => go(e.target.value,'select')}
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-card px-3 text-base font-semibold text-foreground">
          {sections.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <span aria-hidden="true" className="shrink-0 text-muted-foreground">{active+1} of {count}</span>
      </label>

      <div className="min-w-0">
        {sections.map(s => (
          <section key={s.id} id={'panel-'+s.id} role="tabpanel" aria-label={s.label} tabIndex={-1}
            hidden={current.id !== s.id}
            className="min-w-0 rounded-2xl border border-border bg-background p-4 shadow-sm outline-none [overflow-wrap:anywhere] sm:p-7">
            {/* Keep a private working copy and the selected map step alive between panels. */}
            {(current.id === s.id || (s.id === 'review' && openedReview)) && s.render()}
          </section>
        ))}

        <div className="mt-4 flex items-center justify-between gap-3">
          <button type="button" onClick={() => go(sections[active-1].id)} disabled={active === 0}
            aria-label="Previous section"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 py-2 text-small font-medium transition-colors hover:bg-muted disabled:opacity-40">
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
          <span aria-hidden="true" className="hidden text-small text-muted-foreground lg:block">{active+1} of {count}</span>
          {active < count - 1 &&
            <button type="button" onClick={() => go(sections[active+1].id)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-small font-semibold text-primary-foreground transition-colors hover:bg-primary-hover">
              {sections[active+1].label} <ArrowRight className="h-4 w-4 shrink-0" />
            </button>}
        </div>
      </div>
    </div>
  );
}
