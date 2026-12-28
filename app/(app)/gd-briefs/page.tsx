'use client';
import { studentError } from '@/lib/user-errors';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/card';
import { fetchHeadlines, generateBrief } from '@/lib/api';
import type { NewsHeadline } from '@/lib/types';
import { Newspaper, Sparkles, ArrowRight, ExternalLink, Loader2, AlertCircle, Lock, Radar } from 'lucide-react';
import { useUser } from '@/components/user-context';
import { createClient } from '@/lib/supabase/client';

export default function GdBriefsPage() {
  const router = useRouter();
  const [headlines, setHeadlines] = useState<NewsHeadline[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [genError, setGenError] = useState<string | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const { user, hasTierAccess } = useUser();
  const locked = !hasTierAccess('lite');

  // Free-tier rework: a free user gets ONE lifetime GD brief. The backend records
  // the pick in gd_brief_unlocks (service role); we read it to render the right CTA.
  const [unlockedId, setUnlockedId] = useState<string | null>(null);
  const [unlockChecked, setUnlockChecked] = useState(false);

  useEffect(() => {
    let mounted = true;
    if (!locked || !user) { setUnlockChecked(true); return; }
    (async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from('gd_brief_unlocks')
        .select('headline_id')
        .eq('user_id', user.id)
        .limit(1);
      if (!mounted) return;
      setUnlockedId((data?.[0] as { headline_id: string } | undefined)?.headline_id ?? null);
      setUnlockChecked(true);
    })();
    return () => { mounted = false; };
  }, [locked, user]);

  const freeCredit = locked && unlockChecked && !unlockedId;

  useEffect(() => {
    let mounted = true;
    // If the load is still going after 6s (typically a sleeping backend waking
    // up), surface a reassuring hint instead of a silent spinner.
    const slowTimer = setTimeout(() => { if (mounted) setSlow(true); }, 6000);
    (async () => {
      try {
        const supabase = createClient();
        const { data: { session } } = await supabase.auth.getSession();
        const data = await fetchHeadlines(session?.access_token);
        if (!mounted) return;
        setHeadlines(data);
        setLoading(false);
      } catch (err) {
        if (!mounted) return;
        setError(studentError(err, 'Could not load headlines'));
        setLoading(false);
      } finally {
        if (mounted) setSlow(false);
      }
    })();
    return () => { mounted = false; clearTimeout(slowTimer); };
  }, [locked]);

  async function handleGenerate(h: NewsHeadline) {
    if (locked) {
      const isMine = h.id === unlockedId;
      if (!isMine && !freeCredit) { router.push('/upgrade'); return; }
      // Using the one free brief on an already-generated headline: just view it —
      // the backend records the unlock on first free view.
      if (h.has_brief) { router.push('/gd-briefs/' + h.id); return; }
    } else if (h.has_brief) {
      router.push('/gd-briefs/' + h.id);
      return;
    }
    setGenError(null);
    setGeneratingId(h.id);
    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      await generateBrief(h.id, session?.access_token);
      if (locked) setUnlockedId(h.id); // credit consumed (backend recorded it)
      router.push('/gd-briefs/' + h.id);
    } catch (err) {
      setGenError(studentError(err, 'Could not generate brief'));
      setGeneratingId(null);
    }
  }

  const star = headlines ? headlines.find((h) => h.is_star) || null : null;
  const regulars = headlines ? headlines.filter((h) => !h.is_star).slice(0, 9) : [];

  return (
    <div className="min-h-screen bg-muted">
      <main className="container max-w-6xl py-8">
        <div className="mb-8 animate-fade-in">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">GD Briefs</h1>
          <p className="mt-1 text-muted-foreground">
            Today&apos;s most debate-worthy stories. {locked
              ? (freeCredit
                  ? 'Pick any ONE headline for your free GD brief — unlimited briefs on Lite/Pro.'
                  : 'Browse the news free; unlimited GD briefs on Lite/Pro.')
              : 'Click any headline to generate a full GD brief.'}
          </p>
          {/* Two ways on from the daily headlines: the tracked topics a panel is
              likely to actually ask (Topic Radar), and the abstract track. */}
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href="/gd-briefs/radar"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-small font-semibold text-white transition-colors hover:bg-primary-hover"
            >
              <Radar className="h-4 w-4" />
              Topic Radar — what they&apos;ll actually ask
              <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-micro font-semibold">New</span>
            </Link>
            <Link
              href="/gd-briefs/abstract"
              className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/5 px-3.5 py-2 text-small font-semibold text-primary transition-colors hover:bg-primary/10"
            >
              Any GD topic (Abstract, Business, HR, Custom) →
            </Link>
          </div>
        </div>

        {locked && (
          <div className="mb-6 flex flex-col gap-3 rounded-xl border border-border bg-card px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <p className="text-small text-muted-foreground">
                {freeCredit ? (
                  <>You can browse today&apos;s GD-worthy news for free, and <span className="font-medium text-foreground">unlock ONE full GD brief</span> — angles, likely questions, opening &amp; closing lines, cheat-sheet included. Unlimited briefs and source links are Lite/Pro.</>
                ) : unlockedId ? (
                  <>You&apos;ve used your free brief — it stays yours below. <span className="font-medium text-foreground">Unlimited briefs and source links</span> are a Lite/Pro feature.</>
                ) : (
                  <>You can browse today&apos;s GD-worthy news for free. <span className="font-medium text-foreground">Generating a GD brief</span> — angles, likely questions, opening &amp; closing lines — is a Lite/Pro feature.</>
                )}
              </p>
            </div>
            <Link href="/upgrade" className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md bg-primary px-4 text-small font-semibold text-white transition-colors hover:bg-primary-hover">
              Upgrade <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            {slow && (
              <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-small text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                Waking the briefs service — first load after a quiet spell can take up to a minute.
              </div>
            )}
            <SkeletonCard tall />
            <div className="grid gap-4 md:grid-cols-2">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          </div>
        ) : error ? (
          <div className="bg-card rounded-xl border border-border shadow-sm p-6">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
              <div>
                <h3 className="font-semibold text-foreground">Could not load headlines</h3>
                <p className="mt-1 text-base text-muted-foreground">{error}</p>
                <button
                  onClick={() => window.location.reload()}
                  className="mt-3 text-base font-medium text-primary hover:underline"
                >
                  Try again
                </button>
              </div>
            </div>
          </div>
        ) : headlines && headlines.length === 0 ? (
          <div className="bg-card rounded-xl border border-border shadow-sm p-10 text-center">
            <Newspaper className="h-10 w-10 text-muted-foreground/50 mx-auto" />
            <h3 className="mt-4 font-semibold text-foreground">No headlines yet</h3>
            <p className="mt-1 text-base text-muted-foreground">
              Fresh headlines arrive daily. Check back tomorrow.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {genError ? (
              <div className="flex items-start justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-small text-destructive">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{genError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setGenError(null)}
                  className="shrink-0 text-xs font-medium underline hover:opacity-80"
                >
                  Dismiss
                </button>
              </div>
            ) : null}
            {star ? (
              <StarHeadlineCard
                headline={star}
                generating={generatingId === star.id}
                onGenerate={() => handleGenerate(star)}
                locked={locked}
                unlocked={star.id === unlockedId}
                freeCredit={freeCredit}
              />
            ) : null}
            {regulars.length > 0 ? (
              <div className="grid gap-4 md:grid-cols-3 stagger">
                {regulars.map((h) => (
                  <HeadlineCard
                    key={h.id}
                    headline={h}
                    generating={generatingId === h.id}
                    onGenerate={() => handleGenerate(h)}
                    locked={locked}
                    unlocked={h.id === unlockedId}
                    freeCredit={freeCredit}
                  />
                ))}
              </div>
            ) : null}
          </div>
        )}
      </main>
    </div>
  );
}

interface CardProps {
  headline: NewsHeadline;
  generating: boolean;
  onGenerate: () => void;
  locked?: boolean;
  /** free tier: this headline is the user's one unlocked brief */
  unlocked?: boolean;
  /** free tier: the one lifetime brief is still unspent */
  freeCredit?: boolean;
}

function StarHeadlineCard(props: CardProps) {
  const { headline, generating, onGenerate, locked, unlocked, freeCredit } = props;
  return (
    <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden animate-slide-up">
      <div className="grid md:grid-cols-[2fr_3fr]">
        <div className="relative aspect-video md:aspect-auto md:min-h-[240px] bg-navy">
          {headline.thumbnail_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={headline.thumbnail_url}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-navy-foreground/30">
              <Newspaper className="h-16 w-16" />
            </div>
          )}
          <div className="absolute top-3 left-3 flex items-center gap-1.5 rounded-md bg-primary px-2.5 py-1 text-base font-semibold text-primary-foreground shadow">
            <Sparkles className="h-3 w-3" />
            Most GD-worthy today
          </div>
        </div>
        <div className="flex flex-col p-6">
          <div className="flex items-center gap-2 text-base text-muted-foreground">
            <span className="font-medium">{headline.source_name}</span>
            <span>·</span>
            <span>{formatRelativeTime(headline.published_at)}</span>
          </div>
          {locked ? (
            // Free tier: headline visible, source click-through is Lite/Pro.
            <span
              title="Reading the source article is a Lite/Pro feature"
              className="mt-2 text-xl font-bold leading-tight text-foreground cursor-default"
            >
              {headline.title}
            </span>
          ) : (
            <a
              href={headline.source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 text-xl font-bold leading-tight text-foreground hover:text-primary transition-colors group"
            >
              {headline.title}
              <ExternalLink className="ml-1 inline h-4 w-4 opacity-0 group-hover:opacity-100 transition-opacity" />
            </a>
          )}
          {headline.description ? (
            <p className="mt-2 line-clamp-3 text-base text-muted-foreground">{headline.description}</p>
          ) : null}
          {headline.keywords.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {headline.keywords.slice(0, 4).map((kw) => (
                <span
                  key={kw}
                  className="rounded-md bg-accent text-accent-foreground px-2 py-0.5 text-base font-medium"
                >
                  {kw}
                </span>
              ))}
            </div>
          ) : null}
          <div className="mt-auto pt-4">
            {locked && unlocked ? (
              <Link href={'/gd-briefs/' + headline.id} className="btn-primary inline-flex items-center gap-1.5">
                View your free brief
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : locked && freeCredit ? (
              <button
                onClick={onGenerate}
                disabled={generating}
                className="btn-primary inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {generating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Unlocking your brief...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Use your 1 free brief
                  </>
                )}
              </button>
            ) : locked ? (
              <Link href="/upgrade" className="btn-primary inline-flex items-center gap-1.5">
                <Lock className="h-4 w-4" />
                Unlock GD briefs
              </Link>
            ) : headline.has_brief ? (
              <Link
                href={'/gd-briefs/' + headline.id}
                className="btn-primary inline-flex items-center gap-1.5"
              >
                View brief
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <button
                onClick={onGenerate}
                disabled={generating}
                className="btn-primary inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {generating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating brief...
                  </>
                ) : (
                  <>
                    Generate GD brief
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function HeadlineCard(props: CardProps) {
  const { headline, generating, onGenerate, locked, unlocked, freeCredit } = props;
  return (
    <div className="bg-card rounded-xl border border-border shadow-sm flex flex-col overflow-hidden transition-shadow hover:shadow-md">
      <div className="relative aspect-video bg-navy">
        {headline.thumbnail_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={headline.thumbnail_url}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
            }}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-navy-foreground/30">
            <Newspaper className="h-10 w-10" />
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col p-3">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="font-medium">{headline.source_name}</span>
          <span>·</span>
          <span>{formatRelativeTime(headline.published_at)}</span>
        </div>
        {locked ? (
          <span
            title="Reading the source article is a Lite/Pro feature"
            className="mt-1.5 line-clamp-3 text-sm font-semibold leading-snug text-foreground cursor-default"
          >
            {headline.title}
          </span>
        ) : (
          <a
            href={headline.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1.5 line-clamp-3 text-sm font-semibold leading-snug text-foreground hover:text-primary transition-colors"
          >
            {headline.title}
          </a>
        )}
        {headline.keywords.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1">
            {headline.keywords.slice(0, 3).map((kw) => (
              <span
                key={kw}
                className="rounded bg-accent text-accent-foreground px-1.5 py-0.5 text-[10px] font-medium"
              >
                {kw}
              </span>
            ))}
          </div>
        ) : null}
        <div className="mt-auto pt-2">
          {locked && unlocked ? (
            <Link
              href={'/gd-briefs/' + headline.id}
              className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              View your free brief
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : locked && freeCredit ? (
            <button
              onClick={onGenerate}
              disabled={generating}
              className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {generating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Unlocking...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  Use your 1 free brief
                </>
              )}
            </button>
          ) : locked ? (
            <Link
              href="/upgrade"
              className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              <Lock className="h-3.5 w-3.5" />
              Unlock with Lite
            </Link>
          ) : headline.has_brief ? (
            <Link
              href={'/gd-briefs/' + headline.id}
              className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              View brief
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <button
              onClick={onGenerate}
              disabled={generating}
              className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {generating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  Generate brief
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function SkeletonCard(props: { tall?: boolean }) {
  const tallClass = props.tall ? 'h-48 md:h-60' : 'aspect-video';
  return (
    <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden animate-pulse">
      <div className={'bg-muted ' + tallClass} />
      <div className="p-4 space-y-2">
        <div className="h-3 w-1/3 bg-muted rounded" />
        <div className="h-4 w-full bg-muted rounded" />
        <div className="h-4 w-2/3 bg-muted rounded" />
      </div>
    </div>
  );
}

function formatRelativeTime(iso: string): string {
  try {
    const date = new Date(iso);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHr = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHr / 24);
    if (diffSec < 60) return 'just now';
    if (diffMin < 60) return diffMin + 'm ago';
    if (diffHr < 24) return diffHr + 'h ago';
    if (diffDay < 7) return diffDay + 'd ago';
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch {
    return '';
  }
}