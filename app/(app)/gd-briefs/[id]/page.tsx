'use client';
import { studentError } from '@/lib/user-errors';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Card } from '@/components/ui/card';
import { fetchBrief, generateBrief } from '@/lib/api';
import type { GeneratedBriefData } from '@/lib/types';
import { ArrowLeft, ArrowRight, ExternalLink, AlertCircle, Loader2, MessageSquare, Lightbulb, BarChart3, Quote, AlertTriangle, CheckCircle2, Lock, Star, History, Clock, TrendingUp, BookOpen, Compass } from 'lucide-react';
import { useUser } from '@/components/user-context';
import { useTrackAction } from '@/hooks/use-track-action';
import { AddToCheatSheetButton } from '@/components/cheat-sheet/add-to-cheat-sheet-button';
import EngagingLoader from '@/components/engaging-loader';
import { createClient } from '@/lib/supabase/client';
import { BriefOnThisPage } from '@/components/news/brief-on-this-page';

export default function BriefDetailPage() {
  const params = useParams();
  const headlineId = params.id as string;

  const [brief, setBrief] = useState<GeneratedBriefData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // point_texts from this brief that are ALREADY on the user's cheat sheet (any
  // domain tag). Fetched once per brief so each save-star can show its persisted
  // "already added" state instead of resetting to an empty star on every reload.
  const [savedPoints, setSavedPoints] = useState<Set<string>>(new Set());
  const { user, hasTierAccess } = useUser();
  const trackAction = useTrackAction();
  const locked = !hasTierAccess('lite');

  // Free-tier rework: ONE lifetime brief. 'checking' → read gd_brief_unlocks;
  // allowed if this headline is their unlock OR the credit is unspent (the
  // backend records the unlock on first free generate/view — it is the
  // authoritative gate; this is UX).
  const [gate, setGate] = useState<'checking' | 'allowed' | 'denied'>(locked ? 'checking' : 'allowed');

  useEffect(() => {
    let mounted = true;
    if (!locked) { setGate('allowed'); return; }
    if (!user) { setGate('denied'); return; }
    (async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from('gd_brief_unlocks')
        .select('headline_id')
        .eq('user_id', user.id)
        .limit(1);
      if (!mounted) return;
      const mine = (data?.[0] as { headline_id: string } | undefined)?.headline_id ?? null;
      setGate(mine === null || mine === headlineId ? 'allowed' : 'denied');
    })();
    return () => { mounted = false; };
  }, [locked, user, headlineId]);

  useEffect(() => {
    let mounted = true;
    if (gate !== 'allowed') { if (gate === 'denied') setLoading(false); return; }

    // Two-step fetch: try the cached GET first (fast), and if the backend
    // returns 404 because no brief has been generated yet, transparently
    // trigger generation via POST. This was previously showing
    // "Could not load brief — brief not generated yet" on first visit.
    const load = async () => {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      try {
        const cached = await fetchBrief(headlineId, token);
        if (mounted) {
          trackAction('view_gd_brief', 'gd', cached.headline_title ?? headlineId, { headline_id: headlineId });
          setBrief(cached);
          setLoading(false);
        }
        return;
      } catch (err: any) {
        const msg = String(err?.message || '');
        const is404 = msg.includes('(404)') || msg.toLowerCase().includes('not generated');
        if (!is404) {
          if (mounted) {
            setError(msg || 'Could not load brief');
            setLoading(false);
          }
          return;
        }
      }

      // First-visit path — generate then render. Generation is a slower
      // OpenAI call (~5-10s); we keep the loading skeleton up until it returns.
      try {
        const fresh = await generateBrief(headlineId, token);
        if (mounted) {
          trackAction('view_gd_brief', 'gd', fresh.headline_title ?? headlineId, { headline_id: headlineId, generated: true });
          setBrief(fresh);
          setLoading(false);
        }
      } catch (genErr: any) {
        if (mounted) {
          setError(studentError(genErr, 'Could not generate brief'));
          setLoading(false);
        }
      }
    };

    load();
    return () => { mounted = false; };
  }, [headlineId, gate]);

  // Once the brief is loaded, look up which of its data points the user has
  // already saved to their cheat sheet (RLS scopes this to their own rows) so
  // the save-stars render in the persisted "added" state.
  useEffect(() => {
    let mounted = true;
    if (!user || !brief || brief.data_points.length === 0) {
      setSavedPoints(new Set());
      return;
    }
    (async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from('cheatsheet_points')
        .select('point_text')
        .eq('user_id', user.id)
        .in('point_text', brief.data_points);
      if (!mounted) return;
      setSavedPoints(new Set((data ?? []).map((r: { point_text: string }) => r.point_text)));
    })();
    return () => { mounted = false; };
  }, [user, brief]);

  if (gate === 'denied') {
    return (
      <div className="min-h-screen bg-muted">
        <main className="container max-w-3xl py-16">
          <Card className="p-10 text-center">
            <Lock className="h-10 w-10 text-muted-foreground/60 mx-auto" />
            <h1 className="mt-4 text-h2 text-foreground">You&apos;ve used your free GD brief</h1>
            <p className="mt-2 text-body text-muted-foreground max-w-md mx-auto">
              Free includes ONE full brief of your choice — yours is saved under GD Briefs.
              Unlimited briefs — smart angles, likely questions, opening &amp; closing lines —
              are included with Lite and Pro.
            </p>
            <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/upgrade" className="inline-flex items-center gap-1.5 bg-primary text-white text-body font-semibold px-5 py-2.5 rounded-md hover:bg-primary-hover transition-colors">
                Upgrade now
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/gd-briefs" className="inline-flex items-center gap-1.5 text-body font-medium text-muted-foreground hover:text-foreground">
                <ArrowLeft className="h-4 w-4" />
                Browse GD news
              </Link>
            </div>
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted">
      <main className="container max-w-6xl py-10">
        <Link
          href="/gd-briefs"
          className="inline-flex items-center gap-1 text-small font-medium text-muted-foreground hover:text-foreground mb-6 animate-fade-in"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to all briefs
        </Link>

        {loading ? (
          <div className="space-y-6">
            <EngagingLoader variant="inline" label="Preparing your GD brief…" />
            <BriefSkeleton />
          </div>
        ) : error ? (
          <Card className="p-6">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold text-foreground">Could not load brief</h3>
                <p className="mt-1 text-body text-muted-foreground">{error}</p>
              </div>
            </div>
          </Card>
        ) : brief ? (
          <div className="flex gap-8 items-start">
            {/* Main content */}
            <div className="flex-1 min-w-0">
              <BriefContent brief={brief} freeUnlocked={locked} savedPoints={savedPoints} />
            </div>
            {/* Right Rail: On This Page sidebar (hidden on small screens) */}
            <BriefOnThisPage brief={brief} />
          </div>
        ) : null}
      </main>
    </div>
  );
}

function BriefContent(props: { brief: GeneratedBriefData; freeUnlocked?: boolean; savedPoints?: Set<string> }) {
  const b = props.brief;
  function displayDate(value?: string | null) {
    if (!value || !Number.isFinite(Date.parse(value))) return null;
    return new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
  }
  const published = displayDate(b.headline_published_at);
  const created = displayDate(b.created_at);
  return (
    <article className="space-y-6">
      {/* Header — headline title + source link */}
      <Card className="overflow-hidden animate-slide-up">
        {b.headline_thumbnail_url ? (
          <div className="relative aspect-[3/1] bg-navy overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={b.headline_thumbnail_url}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
              onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
            />
          </div>
        ) : null}
        <div className="p-6">
          <div className="flex items-center gap-2 text-small text-muted-foreground mb-2">
            <span className="rounded-md bg-accent text-accent-foreground px-2 py-0.5 font-medium">
              {b.gd_type}
            </span>
            <span>·</span>
            <span className="font-medium">{b.headline_source_name}</span>
          </div>
          <h1 className="text-2xl font-bold leading-tight text-foreground">
            {b.headline_title}
          </h1>
          
          <p className="mt-2 text-small text-muted-foreground">
            {published ? 'Article published ' + published : 'Article date unavailable'}{created && ' · Brief prepared ' + created}
          </p>
          <a
            href={b.headline_source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1 text-small font-medium text-primary hover:underline"
          >
            Read original article
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </Card>

      <details className="rounded-xl border border-border bg-card p-5">
        <summary className="cursor-pointer text-body font-semibold text-foreground">Practise a 45-second opening</summary>
        <p className="mt-2 text-small leading-relaxed text-muted-foreground">
          Pick one claim, check its date in the original article and say why it matters. Finish with one piece of evidence that would change your mind.
        </p>
        <textarea aria-label="Draft an opening" rows={3} maxLength={900} placeholder="My view is…"
          className="mt-3 w-full rounded-lg border border-border bg-background p-3 text-body text-foreground" />
        <p className="mt-1 text-small text-muted-foreground">This draft lasts only while the page is open.</p>
      </details>
      {/* Summary */}
      <Card id="brief-summary" className="p-6 animate-slide-up scroll-mt-24" style={{ animationDelay: '60ms' }}>
        <SectionHeading icon={<MessageSquare className="h-4 w-4" />}>
          Summary
        </SectionHeading>
        <p className="mt-3 text-body leading-relaxed text-foreground/90">{b.summary}</p>
      </Card>

      {/* Past · Present · Expected Future */}
      {(b.timeline?.past || b.timeline?.present || b.timeline?.future) ? (
        <Card id="brief-timeline" className="p-6 animate-slide-up scroll-mt-24" style={{ animationDelay: '90ms' }}>
          <SectionHeading icon={<History className="h-4 w-4" />}>
            Past · Present · Expected Future
          </SectionHeading>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {b.timeline?.past ? (
              <div className="rounded-lg border border-border bg-muted/30 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <History className="h-3.5 w-3.5 text-primary" /> Past roots
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-foreground/90">{b.timeline.past}</p>
              </div>
            ) : null}
            {b.timeline?.present ? (
              <div className="rounded-lg border border-border bg-muted/30 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <Clock className="h-3.5 w-3.5 text-primary" /> Present stakes
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-foreground/90">{b.timeline.present}</p>
              </div>
            ) : null}
            {b.timeline?.future ? (
              <div className="rounded-lg border border-border bg-muted/30 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <TrendingUp className="h-3.5 w-3.5 text-primary" /> Expected future
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-foreground/90">{b.timeline.future}</p>
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}

      {/* Likely Questions */}
      {b.likely_questions.length > 0 ? (
        <Card id="brief-likely-questions" className="p-6 animate-slide-up scroll-mt-24" style={{ animationDelay: '120ms' }}>
          <SectionHeading icon={<Quote className="h-4 w-4" />}>
            Likely GD questions
          </SectionHeading>
          <ul className="mt-3 space-y-2">
            {b.likely_questions.map((q, i) => (
              <li key={i} className="flex gap-3">
                <span className="text-primary font-semibold shrink-0">{i + 1}.</span>
                <span className="text-foreground/90">{q}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {/* Smart Angles */}
      {b.smart_angles.length > 0 ? (
        <Card id="brief-smart-angles" className="p-6 animate-slide-up scroll-mt-24" style={{ animationDelay: '180ms' }}>
          <SectionHeading icon={<Lightbulb className="h-4 w-4" />}>
            Smart angles
          </SectionHeading>
          <p className="text-small text-muted-foreground mt-1">
            Non-obvious perspectives that make you stand out
          </p>
          <ul className="mt-4 space-y-3">
            {b.smart_angles.map((angle, i) => (
              <li key={i} className="flex gap-3">
                <CheckCircle2 className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                <span className="text-foreground/90">{angle}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {/* Data Points */}
      {b.data_points.length > 0 ? (
        <Card id="brief-data-points" className="p-6 animate-slide-up scroll-mt-24" style={{ animationDelay: '240ms' }}>
          <SectionHeading icon={<BarChart3 className="h-4 w-4" />}>
            Data points to cite
          </SectionHeading>
          <p className="text-small text-muted-foreground mt-1">
            Concrete numbers with attribution — drop these to sound credible.
            <span className="text-foreground/70"> Tap the <Star className="inline h-3 w-3 -mt-0.5 fill-primary text-primary" aria-hidden="true" /> on any point to save it to your cheat sheet.</span>
          </p>
          <ul className="mt-4 space-y-3">
            {b.data_points.map((dp, i) => (
              <li key={i} className="rounded-md bg-muted p-3 text-body text-foreground/90 flex items-start justify-between gap-2">
                <span>{dp}</span>
                <AddToCheatSheetButton
                  content={dp}
                  sourceTopic={b.headline_title}
                  sourceHeadlineId={b.headline_id}
                  freeUnlocked={props.freeUnlocked}
                  initiallySaved={props.savedPoints?.has(dp) ?? false}
                />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {/* Opening Lines */}
      {b.opening_lines.length > 0 ? (
        <Card id="brief-opening-lines" className="p-6 animate-slide-up scroll-mt-24" style={{ animationDelay: '300ms' }}>
          <SectionHeading icon={<Quote className="h-4 w-4" />}>
            Opening lines
          </SectionHeading>
          <p className="text-small text-muted-foreground mt-1">
            How to start the discussion with authority
          </p>
          <ul className="mt-4 space-y-3">
            {b.opening_lines.map((line, i) => (
              <li key={i} className="rounded-md bg-accent/30 p-3 text-body italic text-foreground/90">
                &quot;{line}&quot;
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {/* Counter Arguments */}
      {b.counter_arguments.length > 0 ? (
        <Card id="brief-counter-arguments" className="p-6 animate-slide-up scroll-mt-24" style={{ animationDelay: '360ms' }}>
          <SectionHeading icon={<AlertTriangle className="h-4 w-4" />}>
            Counter-arguments
          </SectionHeading>
          <p className="text-small text-muted-foreground mt-1">
            What the other side will say — prepare your response
          </p>
          <ul className="mt-4 space-y-3">
            {b.counter_arguments.map((arg, i) => (
              <li key={i} className="flex gap-3">
                <AlertTriangle className="h-5 w-5 text-warning shrink-0 mt-0.5" />
                <span className="text-foreground/90">{arg}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {/* Closing Lines */}
      {b.closing_lines.length > 0 ? (
        <Card id="brief-closing-lines" className="p-6 animate-slide-up scroll-mt-24" style={{ animationDelay: '420ms' }}>
          <SectionHeading icon={<Quote className="h-4 w-4" />}>
            Closing lines
          </SectionHeading>
          <p className="text-small text-muted-foreground mt-1">
            How to wrap with a memorable takeaway
          </p>
          <ul className="mt-4 space-y-3">
            {b.closing_lines.map((line, i) => (
              <li key={i} className="rounded-md bg-accent/30 p-3 text-body italic text-foreground/90">
                &quot;{line}&quot;
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {/* Notable Voices & Editorials */}
      {b.notable_voices && b.notable_voices.length > 0 ? (
        <Card id="brief-voices" className="p-6 animate-slide-up scroll-mt-24" style={{ animationDelay: '450ms' }}>
          <SectionHeading icon={<BookOpen className="h-4 w-4" />}>
            Voices, thinkers &amp; editorials
          </SectionHeading>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {b.notable_voices.map((v, i) => (
              <div key={i} className="rounded-lg border border-border bg-muted/25 p-3.5">
                <p className="text-sm font-semibold text-foreground">{v.speaker}</p>
                {v.context ? <p className="text-xs text-muted-foreground">{v.context}</p> : null}
                <p className="mt-2 text-sm leading-relaxed text-foreground/90">{v.take}</p>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {/* Further Reading — Verified Articles, Blogs & Reports */}
      {b.further_reading && b.further_reading.length > 0 ? (
        <Card id="brief-reading" className="p-6 animate-slide-up scroll-mt-24" style={{ animationDelay: '480ms' }}>
          <SectionHeading icon={<ExternalLink className="h-4 w-4" />}>
            Further reading — articles, blogs &amp; news
          </SectionHeading>
          <p className="text-small text-muted-foreground mt-1">
            Open verified sources to build deeper context before the discussion
          </p>
          <div className="mt-4 space-y-2.5">
            {b.further_reading.map((item, i) => (
              <a
                key={i}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start justify-between gap-3 rounded-lg border border-border bg-muted/20 p-3.5 transition-colors hover:border-primary/40 hover:bg-muted/40"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-primary">{item.source}</p>
                  <p className="mt-0.5 text-sm font-medium text-foreground">{item.title}</p>
                  {item.takeaway ? <p className="mt-1 text-xs text-muted-foreground">{item.takeaway}</p> : null}
                </div>
                <ExternalLink className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
              </a>
            ))}
          </div>
        </Card>
      ) : null}

      {/* Explore Related GD Topics */}
      {b.related_topics && b.related_topics.length > 0 ? (
        <Card id="brief-related-topics" className="p-6 animate-slide-up scroll-mt-24" style={{ animationDelay: '510ms' }}>
          <SectionHeading icon={<Compass className="h-4 w-4" />}>
            Explore broader &amp; related GD topics
          </SectionHeading>
          <p className="text-small text-muted-foreground mt-1">
            Click any related topic to generate a full GD playbook for it
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {b.related_topics.map((t, i) => (
              <Link
                key={i}
                href={`/gd-briefs/abstract?topic=${encodeURIComponent(t)}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
              >
                <span>{t}</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            ))}
          </div>
        </Card>
      ) : null}
    </article>
  );
}

function SectionHeading(props: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <h2 className="text-small font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-2">
      <span className="text-primary">{props.icon}</span>
      {props.children}
    </h2>
  );
}

function BriefSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <Card className="overflow-hidden">
        <div className="aspect-[3/1] bg-muted" />
        <div className="p-6 space-y-3">
          <div className="h-3 w-1/4 bg-muted rounded" />
          <div className="h-6 w-3/4 bg-muted rounded" />
        </div>
      </Card>
      <Card className="p-6 space-y-3">
        <div className="h-3 w-1/3 bg-muted rounded" />
        <div className="h-4 w-full bg-muted rounded" />
        <div className="h-4 w-2/3 bg-muted rounded" />
      </Card>
      <Card className="p-6 space-y-3">
        <div className="h-3 w-1/3 bg-muted rounded" />
        <div className="h-4 w-full bg-muted rounded" />
        <div className="h-4 w-5/6 bg-muted rounded" />
        <div className="h-4 w-4/6 bg-muted rounded" />
      </Card>
    </div>
  );
}