import PracticeReturn from '@/components/practice/practice-return';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { getCachedAuthUser, getCachedUserRow } from '@/lib/supabase/auth-cached';
import { computeReadiness, type ReadinessSubmission } from '@/lib/readiness';
import { nextAction, computeFreeQuota } from '@/lib/next-action';
import { SCORE_DIMENSIONS, type ScoreDimension } from '@/lib/constants';
import { GUESSTIMATE_DIMENSIONS, type GuesstimateDimension } from '@/lib/constants';
import type { UserRow } from '@/lib/types';
import { effectiveTier } from '@/lib/tier';
import IndiaWelcome, { indiaPeriod } from '@/components/dashboard/india-welcome';
import { welcomeName } from '@/lib/welcome-name';
import DashboardClient from '@/components/dashboard-client';
import IrisLauncher from '@/components/feedback/feedback-launcher';
import WarmupCard from '@/components/dashboard/warmup-card';
import SolutionStudySection from '@/components/dashboard/solution-study-section';
import GuestPreviewFrame from '@/components/guest/guest-preview-frame';
import GuestPracticeActions from '@/components/guest/guest-practice-actions';
import GuestStartButton from '@/components/guest/guest-start-button';
// NOTE: lib/dashboard/guest-sample.ts is now unreferenced. Left on disk rather
// than deleted so the diff stays reviewable; safe to remove in a follow-up.
import { getDailyTodayServerSide } from '@/lib/daily-server';
import { getHeatmap } from '@/lib/dashboard/heatmap';
import { interviewTrend } from '@/lib/dashboard/interview-trend';
import { getActivityFeed as getRecent } from '@/lib/dashboard/recent';
import { getCohortActivity } from '@/lib/dashboard/activity-feed';
import { getPeerProximity } from '@/lib/dashboard/peer-proximity';
import { getProofRail } from '@/lib/dashboard/proof-rail';
import { getSkillGraph } from '@/lib/dashboard/skill-graph';
import { getDemoUserIdsCached, notInList } from '@/lib/dashboard/demo-users';
import { getNodeOpenTargets } from '@/lib/dashboard/node-to-case';
import { getTodayMeta } from '@/lib/dashboard/today-meta';
import { getDailyProgress } from '@/lib/dashboard/daily-progress';
import { dashPhotoForBrief, dashPhotoForItem } from '@/lib/dashboard/photos';
import { dailyLineIN } from '@/lib/dashboard/daily-lines';
import { contentMarketOf } from '@/lib/market';
import { requestRegion } from '@/lib/market-page';
import { runMarketScoped, scopeUsersToMarket } from '@/lib/market-db';
import UsDashboardPage from '@/components/us/dashboard/us-dashboard-page';
import UsStartButton from '@/components/us/marketing/start-button';
import { Eyebrow } from '@/components/us/ui';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  // Cached: layout already called this — React.cache() returns the prior
  // result with zero extra Supabase calls.
  const authUser = await getCachedAuthUser();
  // ── Guest preview ────────────────────────────────────────────────────
  // Logged-out visitors get a fully alive SAMPLE dashboard (no DB reads) so the
  // product looks intriguing, wrapped in an inert frame where every action is
  // gated behind "Sign in to continue". MUST return BEFORE any Supabase client
  // is created — createServiceClient() needs SUPABASE_SERVICE_ROLE_KEY, which
  // guests (and some local envs) don't have, so building it would throw.
  // GUEST MODE (0045, revised 2026-08-10 to the owner spec). This branch is
  // the COLD START only — a visitor with no session at all, before they have
  // clicked anything.
  //
  // A guest WITH an anonymous session falls through to the real dashboard
  // below, deliberately. That is the spec: after Explore MECE they see the
  // actual product, with every case and guesstimate visible, gated by the
  // submit wall rather than hidden behind a lesser page. Safe to hand them
  // because a just-onboarded real user has zero history too and already runs
  // this exact path — the aggregates all tolerate an empty account.
  // Their own data is genuinely empty, and `is_guest` keeps them out of
  // leaderboards, the activity feed, peer proximity and the proof rail.
  if (!authUser) {
    // GUEST MODE (0045): this branch is now the COLD START only — a visitor
    // whose first server request carried no cookie, because anonymous sessions
    // are minted on a click, never on mount (crawler safety). Once they click
    // Start they have a real anon session and fall through to the live path
    // below with their OWN data, so the sample numbers are never shown to
    // someone who has actually practised.
    //
    // The old chrome is gone deliberately: no "you're exploring a live demo"
    // banner, no sticky login bar, and nothing is `pointer-events-none`. The
    // product decision was that this must not read as a demo or nag for a
    // login — it offers the one action that matters and gets out of the way.
    // Today's real pair — the same case a signed-in user sees, and the same
    // one the landing page advertises. Guests must not be shown a different
    // case from the one they were promised on "/".
    // 'static' = the anon-key client, exactly what the landing page uses and
    // known to work for a visitor with no session. The default 'session' client
    // is cookie-backed, and a cold-start guest has no cookie — any hiccup there
    // is swallowed by getDailyTodayServerSide's catch and returns all-nulls,
    // which made the whole actions block silently render nothing.
    // MARKETS (0070): the cold-start visitor gets the daily of the region the
    // middleware placed them in.
    const guestContent = contentMarketOf(requestRegion());
    // US / Europe cold start (2026-09-26 redesign): same single action, in the
    // US vocabulary and style. No DB read needed — Start mints the session.
    if (guestContent === 'US') {
      return (
        <div className="mx-auto flex min-h-[62vh] max-w-lg flex-col items-center justify-center px-4 py-14 text-center">
          <Eyebrow>Today&apos;s practice</Eyebrow>
          <h1 className="mt-4 font-display text-[32px] leading-tight text-foreground sm:text-[38px]">
            Practice a real case interview, right now.
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
            Today&apos;s case and market sizing question are open to everyone. No account, no email. Sign up only when
            you want to keep your score.
          </p>
          <div className="mt-7">
            <UsStartButton visitorLabel="Start practicing" />
          </div>
          <p className="mt-5 text-[13px] text-muted-foreground">
            Have an account?{' '}
            <Link href="/login?next=%2Fdashboard" className="font-medium text-foreground underline underline-offset-2 hover:text-primary">
              Log in
            </Link>
          </p>
        </div>
      );
    }
    const guestDaily = await getDailyTodayServerSide('static', guestContent);
    // The synthetic dashboard is GONE. It was a picture of someone else's
    // progress — 24 invented submissions, a fake streak, CTAs wired to
    // /practice and `demo-case-N` ids. Every complaint about this page traced
    // back to it: taps that went nowhere, a redirect to /practice, and real
    // buttons lost among fake ones. A visitor with no history is not helped by
    // being shown a stranger's.
    //
    // What replaces it is the only thing that was ever true here: today's
    // three real actions, and one honest line about what an account adds.
    return (
      <GuestPreviewFrame next="/dashboard">
        {/* ONE action. Reached only by typing /dashboard directly with no
            session — Explore MECE now mints the session and hard-navigates, so
            it never lands here. Deliberately not a mini-dashboard: the previous
            version offered "browse the library", which sent people to
            /practice, into the login overlay, and back again. That detour is
            what the owner asked to remove. Start, and you are on the real
            dashboard. */}
        <div className="container flex min-h-[60vh] max-w-md flex-col items-center justify-center py-10 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {/* US returned above; this branch is India only. */}
            Practise a real case, right now
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
            Today&apos;s case and guesstimate are open to everyone — no account, no email. You only sign up when you
            want your score.
          </p>
          <div className="mt-7 w-full max-w-xs">
            <GuestStartButton label="Start practising" />
          </div>
        </div>
      </GuestPreviewFrame>
    );
  }

  const supabase = createClient(); // real client is synchronous (Phase 1)
  // Service-role client for cross-user aggregates (cohort benchmark, peer
  // proximity, proof rail, global rank). users/submissions are owner-scoped
  // under RLS, so the cookie client cannot read other users' rows. These run
  // server-side only and never expose raw rows/PII to the client.
  const svc = createServiceClient();

  // Same — layout already fetched this. We still type-coerce locally.
  const layoutUserRow = await getCachedUserRow(authUser.id);

  // Demo/showcase account ids — excluded from every cross-user aggregate
  // below (rank, headcount, cohort benchmark). Cheap (0-2 rows) and fails
  // open to [] if migration 0044 hasn't run yet.
  const demoIds = await getDemoUserIdsCached();
  const exclDemo = notInList(demoIds);

  // MARKETS (0070): the account's locked market decides its daily pair, its
  // rank pool and its rival. India accounts (and unstamped ones) → 'IN'.
  const content = contentMarketOf(layoutUserRow?.market);

  // Fetch daily content first since other queries (proof rail) depend on it
  const dailyToday = await getDailyTodayServerSide('session', content);

  // US / Europe accounts get the US dashboard (2026-09-26 redesign). It runs
  // its own three owner-scoped reads; nothing below this line runs for them,
  // and nothing below this line changed for India.
  if (content === 'US') {
    return <UsDashboardPage authUser={authUser} userRow={layoutUserRow} daily={dailyToday} />;
  }

  // Parallel fetches for performance. The users query is removed from this
  // Promise.all — replaced by the cached layoutUserRow above. One fewer DB
  // round-trip per dashboard render.
  const [rawSubsRes, attemptsRes, benchmarkRes, heatmap, activityFeed, peerProximity, cohortActivity, proofRail, skillGraph] = await Promise.all([
    supabase
      .from('submissions')
      // Only what this page reads (2026-10-07). The full answer text and the
      // full feedback record of EVERY submission used to be fetched and parsed
      // on each dashboard view; the readiness model, the guesstimate chart and
      // the quota read only the score breakdown, taken here as a JSON path.
      .select('id, user_id, case_id, attempt_id, score, ranked, created_at, breakdown:feedback_json->breakdown, cases(type, difficulty, title)')
      .eq('user_id', authUser.id)
      .order('created_at', { ascending: true }),
    supabase
      .from('case_attempts')
      .select('submission_id, is_first_attempt')
      .eq('user_id', authUser.id),
    (() => {
      // Cohort benchmark — the per-dimension averages every user is compared
      // against on the radar. Demo submissions are excluded so a seeded
      // account cannot move the bar for real users.
      // Two fields of each record (JSON paths), not 100 whole feedback records
      // per dashboard view (2026-10-07). Same rows, same filter.
      const q = svc
        .from('submissions')
        .select('rubric:feedback_json->>rubric, breakdown:feedback_json->breakdown')
        .eq('ranked', true).not('feedback_json', 'is', null)
        .limit(100);
      return exclDemo ? q.not('user_id', 'in', exclDemo) : q;
    })(),
    getHeatmap(supabase, authUser.id),
    getRecent(supabase, authUser.id),
    getPeerProximity(svc, authUser.id, content),
    getCohortActivity(svc, content),
    getProofRail(svc, dailyToday.case?.id ?? null),
    getSkillGraph(supabase, authUser.id),
  ]);

  const [nodeTargets, todayMeta] = await Promise.all([
    getNodeOpenTargets(supabase, authUser.id, skillGraph.nodes as any, content),
    getTodayMeta(svc, dailyToday.case?.id ?? null)
  ]);

  // userRow comes from the cached layout call, NOT a fresh query.
  const userRow = layoutUserRow;
  const rawSubs = rawSubsRes.data;
  const latest = rawSubs?.[rawSubs.length - 1];
  const lastPractice = latest?.ranked === false && latest.attempt_id ? latest : null;
  const attempts = attemptsRes.data;

  const firstByesSub = new Map<string, boolean>(
    (attempts ?? []).map((a: any) => [a.submission_id, a.is_first_attempt])
  );

  const submissions: ReadinessSubmission[] = (rawSubs ?? []).map((s: any) => ({
    id: s.id,
    user_id: s.user_id,
    case_id: s.case_id,
    answer_text: '', // not fetched; nothing on this page reads it
    score: s.ranked ? s.score : null,
    // Rebuilt from the selected breakdown: every reader on this page uses
    // feedback_json?.breakdown and nothing else.
    feedback_json: s.ranked && s.breakdown != null ? { breakdown: s.breakdown } : null,
    created_at: s.created_at,
    case_type: s.cases?.type ?? null,
    case_difficulty: s.cases?.difficulty ?? null,
    is_first_attempt: firstByesSub.get(s.id) ?? true,
  }));

  // Has today's daily case / guesstimate already been done? Derived from the
  // submissions we just mapped — no extra query. Drives the "Attempted · 85"
  // state on the dashboard cards instead of inviting a re-start the free tier
  // isn't even allowed to make.
  const dailyProgress = getDailyProgress(
    submissions,
    dailyToday.case?.id ?? null,
    dailyToday.guesstimate?.id ?? null,
  );

  const tier = effectiveTier(userRow);
  const streak = userRow?.streak_count ?? 0;
  const points = userRow?.points ?? 0;
  const isGuestSession = authUser.is_anonymous === true || userRow?.is_guest === true;
  const firstName = isGuestSession ? null : welcomeName(
    userRow?.full_name, userRow?.name, authUser.user_metadata?.full_name, authUser.user_metadata?.name,
  );
  const reviewHref = !isGuestSession && latest
    ? lastPractice
      ? '/history/' + lastPractice.attempt_id + '#review'
      : latest.ranked && latest.score != null ? '/results/' + latest.id : null
    : null;

  // --- peer comparison (O(1) rank, restored from the original dashboard) ---
  // Demo/showcase accounts are excluded so a seeded Pro history cannot push
  // every real user down a rank or dilute the percentile (demoIds resolved above).
  // MARKETS (0070): ranked within the account's own market.
  const rankQ = (scoped: boolean) => {
    const base = svc.from('mece_ranked_members').select('id', { count: 'exact', head: true }).gt('points', points);
    const q = scoped ? scopeUsersToMarket(base, content) : base;
    return exclDemo ? q.not('id', 'in', exclDemo) : q;
  };
  const totalQ = (scoped: boolean) => {
    const base = svc.from('mece_ranked_members').select('id', { count: 'exact', head: true });
    const q = scoped ? scopeUsersToMarket(base, content) : base;
    return exclDemo ? q.not('id', 'in', exclDemo) : q;
  };
  const [rankCountRes, totalCountRes, membership] = await Promise.all([
    runMarketScoped(content, rankQ),
    runMarketScoped(content, totalQ),
    svc.from('mece_ranked_members').select('id').eq('id', authUser.id).maybeSingle(),
  ]);
  const rankNum = membership.data && rankCountRes.count != null ? rankCountRes.count + 1 : null;
  const totalUsers = totalCountRes.count ?? 0;
  const percentile = rankNum != null && totalUsers > 1 ? Math.round(((totalUsers - rankNum) / (totalUsers - 1)) * 100) : null;
  const scored = submissions.filter((s) => s.score != null && s.case_type !== 'guesstimate');
  const avgScore = scored.length ? Math.round(scored.reduce((a, s) => a + (s.score as number), 0) / scored.length) : null;
  // The warm-up is a pre-signup tap-through BASELINE. Once the user has any real
  // scored submission it becomes noise — and worse, a low warm-up sitting at the
  // top gets mistaken for their real case score. So it only shows on a fresh
  // account (no real scores yet) and now renders at the BOTTOM, never the top.
  const hasRealScore = submissions.some((s) => s.score != null);

  // --- (readiness/action/quota built below, after the benchmark) ---

  // Reconciled global cohort benchmark
  const benchmarkAgg: Record<string, { sum: number; count: number }> = {};
  (benchmarkRes.data || []).forEach((sub) => {
    // Guesstimates use a different 5-dim rubric (1..5) — keep them out of the 6-dim
    // case benchmark so their `structure` (1..5) doesn't pollute case `structure` (0..25).
    if ((sub as { rubric?: string | null }).rubric === 'guesstimate') return;
    const breakdown = (sub as { breakdown?: Record<string, number> | null }).breakdown;
    if (breakdown) {
      Object.entries(breakdown).forEach(([dim, val]) => {
        if (typeof val === 'number') {
          if (!benchmarkAgg[dim]) benchmarkAgg[dim] = { sum: 0, count: 0 };
          benchmarkAgg[dim].sum += val;
          benchmarkAgg[dim].count++;
        }
      });
    }
  });
  
  const benchmark: Partial<Record<ScoreDimension, number>> = {};
  Object.entries(benchmarkAgg).forEach(([dim, { sum, count }]) => {
    if (count > 0) benchmark[dim as ScoreDimension] = Math.round(sum / count);
  });

  // --- pure, verified pipeline ---
  const readiness = computeReadiness({ submissions, streak });
  const action = nextAction(readiness, tier);
  const quota = computeFreeQuota(tier, submissions);

  const trajectory = submissions
    .filter((s) => s.score != null && (s.is_first_attempt ?? true) && s.case_type !== 'guesstimate')
    .map((s) => s.score as number);

  // --- Guesstimate skills (separate 5-dim chart; guesstimates only) ---
  const guesstimateSubs = submissions.filter(
    (s) => s.case_type === 'guesstimate' && s.score != null
  );
  const gAgg: Record<string, { sum: number; count: number }> = {};
  guesstimateSubs.forEach((s) => {
    const bd = (s.feedback_json as { breakdown?: Record<string, number> })?.breakdown;
    if (!bd) return;
    GUESSTIMATE_DIMENSIONS.forEach((dim) => {
      const v = bd[dim];
      if (typeof v === 'number') {
        if (!gAgg[dim]) gAgg[dim] = { sum: 0, count: 0 };
        gAgg[dim].sum += v;
        gAgg[dim].count++;
      }
    });
  });
  const guesstimateSkills: Partial<Record<GuesstimateDimension, number>> = {};
  GUESSTIMATE_DIMENSIONS.forEach((dim) => {
    if (gAgg[dim]?.count) guesstimateSkills[dim] = gAgg[dim].sum / gAgg[dim].count;
  });
  const guesstimateCount = guesstimateSubs.length;

  // Width math: max-w-6xl (1152px) → max-w-7xl (1280px) is a 128px bump.
  // Constellation map width = container - inner padding (72px) - side panel
  // (320px). Old: 1152 - 72 - 320 = 760px wide × 520 minHeight → aspect 1.46.
  // New: 1280 - 72 - 320 = 888px wide. To preserve the ~1.46 ratio we bumped
  // the constellation's minHeight to 600 inside
  // components/dashboard/constellation.tsx (888 / 600 ≈ 1.48). All other
  // grids on the dashboard are fractional (1fr / 1.5fr) so they scale
  // proportionally without further tuning.
  // GUEST MODE: a guest now sees the real dashboard, so it must say plainly
  // that this is not yet an account. Sits at the very top of the page rather
  // than in a sticky bar so it is part of the content, not chrome to dismiss.

  // Top of the dashboard (2026-09-30): a photo of what today's case, brief and
  // guesstimate are each about, and the line of the day (IST). Pure, no I/O.
  // `avoid` keeps two cards from showing the same picture on a shared-topic day.
  const heroPhoto = dashPhotoForItem({
    title: todayMeta.casePick?.title ?? dailyToday.case?.title,
    cluster: todayMeta.casePick?.cluster,
    type: dailyToday.case?.type,
    seed: dailyToday.case?.id,
  });
  const guessPhoto = dashPhotoForItem(
    { title: dailyToday.guesstimate?.title, type: 'guesstimate', seed: dailyToday.guesstimate?.id },
    [heroPhoto.id],
  );
  const briefPhoto = dashPhotoForBrief(dailyToday.brief, [heroPhoto.id, guessPhoto.id]);
  const top = { heroPhoto, briefPhoto, guessPhoto, line: dailyLineIN(dailyToday.date, dailyToday.case?.type, todayMeta.casePick?.cluster) };

  return (
    <div className="india-dashboard container max-w-7xl pb-10 pt-3">
      <IndiaWelcome
        firstName={firstName}
        period={indiaPeriod(new Date())}
        progress={dailyProgress}
        returning={submissions.length > 0}
        reviewHref={reviewHref}
        lastKind={submissions.at(-1)?.case_type === 'guesstimate' ? 'guesstimate' : 'case'}
        hasCase={!!dailyToday.case}
        hasEstimate={!!dailyToday.guesstimate}
      />
      {isGuestSession && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t py-4">
          <div className="min-w-[15rem] flex-1">
            <p className="text-[14px] font-semibold text-foreground">
              You&apos;re practising without an account
            </p>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted-foreground">
              Today&apos;s case and guesstimate are open. Create an account to get your score, keep your history and
              unlock the full library.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/login?next=/dashboard"
              className="inline-flex items-center justify-center rounded-full border border-border bg-card px-4 py-2.5 text-[13px] font-medium text-foreground transition-colors hover:bg-muted"
            >
              Log in
            </Link>
            <Link
              href="/signup?next=/dashboard"
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-2.5 text-[13px] font-semibold text-white shadow-sm transition-colors hover:bg-primary-hover"
            >
              Sign up free
            </Link>
          </div>
        </div>
      )}
      {!isGuestSession && <PracticeReturn userId={authUser.id}>
        {lastPractice && (
          <section className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-5">
            <div className="min-w-0 flex-1 basis-64">
              <p className="text-micro font-semibold uppercase tracking-widest text-muted-foreground">Continue learning</p>
              <h2 className="mt-1 text-xl font-semibold tracking-tight">{(lastPractice.cases as unknown as {title?:string})?.title || 'Your last practice session'}</h2>
              <p className="mt-1 text-small text-muted-foreground">Revisit one assumption and explain it in your own words. No extra attempt needed.</p>
            </div>
            <Link href={'/history/' + lastPractice.attempt_id + '#review'} className="rounded-lg bg-primary px-4 py-3 text-small font-semibold text-primary-foreground hover:bg-primary-hover">Review my approach</Link>
          </section>
        )}
      </PracticeReturn>}
      <DashboardClient
        userName={firstName ?? 'there'}
        points={points}
        readiness={readiness}
        action={action}
        quota={quota}
        benchmark={benchmark}
        trajectory={trajectory}
        // The client reads only score + case type, in order (2026-10-07);
        // sending whole rows put every answer and feedback blob in the page.
        submissions={submissions.map((s) => ({ score: s.score, case_type: s.case_type }))}
        rankNum={rankNum}
        totalUsers={totalUsers}
        percentile={percentile}
        avgScore={avgScore}
        streak={streak}
        initialDaily={dailyToday}
        guesstimateSkills={guesstimateSkills}
        guesstimateCount={guesstimateCount}
        heatmap={heatmap}
        trend={interviewTrend(submissions, (rawSubs ?? []).map((row: any) => row.cases?.title), new Date())}
        activityFeed={activityFeed}
        peerProximity={peerProximity}
        cohortActivity={cohortActivity}
        proofRail={proofRail}
        skillGraph={skillGraph}
        nodeTargets={nodeTargets}
        todayMeta={todayMeta}
        dailyProgress={dailyProgress}
        intl={(content as string) === 'US'}
        top={top}
      />
      {!hasRealScore && (
        <div className="lined-extra">
          <WarmupCard caseId={dailyToday.case?.id ?? null} guessId={dailyToday.guesstimate?.id ?? null} />
        </div>
      )}
      {/* Study a solution — case decompositions + cohort stats, with the
          attempt gate stated honestly. Renders nothing when there is nothing
          to show, and never blocks the dashboard if it fails. */}
      <div className="lined-extra lined-study">
        <SolutionStudySection user={userRow as UserRow | null} userId={authUser?.id ?? null} market={content} />
      </div>
      <IrisLauncher completed={submissions.length} />
    </div>
  );
}
