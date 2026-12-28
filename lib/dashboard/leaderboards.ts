import type { SupabaseClient } from '@supabase/supabase-js';
import { getDemoUserIdsCached, notInList } from './demo-users';
import type { ContentMarket } from '@/lib/market';
import { runMarketScoped, scopeUsersToMarket } from '@/lib/market-db';

/**
 * Real leaderboard + rivalry data. Everything here is computed from live rows
 * (users / submissions / case_attempts) via the SERVICE-ROLE client — never
 * mocked. users is owner-scoped under RLS, so the cookie client can't read
 * cross-user rows; these functions must be called from a server component with
 * the service client.
 *
 * No PII (email) ever leaves this module — only name / avatar / points.
 */

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export interface LbRow {
  id: string;
  name: string;
  avatar_url: string | null;
  points: number;
  rank: number;
  submissions: number;
  college: string | null;
  linkedinUrl: string | null;   // null = not shown (no URL or opted out)
  isYou: boolean;
}

export interface Rival {
  name: string;
  points: number;
  gap: number;            // absolute points difference vs. you
  weeklyGain: number;     // real points they earned in the last 7 days
  etaDays: number | null; // days for them to close `gap` at their pace; null if they've been idle
}

export interface YouSummary {
  rank: number;
  points: number;
  total: number;
  percentile: number | null; // top X% (1 = top 1%)
  ahead: Rival | null;       // the person directly above you — your target
  behind: Rival | null;      // the person directly below you — chasing you
  weeklyGain: number;        // your own real 7-day points
}

export interface LeaderboardView {
  rows: LbRow[];
  you: YouSummary | null;
  total: number;
  scopeLabel: string;        // e.g. "All India" or "IIM Ahmedabad"
}

/** Real 7-day points (sum of first-attempt submission scores) for a set of users. */
async function weeklyGainByUser(
  svc: SupabaseClient,
  userIds: string[],
): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  if (!userIds.length) return out;
  const since = new Date(Date.now() - WEEK_MS).toISOString();
  try {
    const { data } = await svc
      .from('mece_first_ranked_attempts')
      .select('user_id, score')
      .in('user_id', userIds)
      .gte('created_at', since);
    for (const r of (data as any[]) || []) {
      const score = r?.score ?? 0;
      out[r.user_id] = (out[r.user_id] || 0) + (typeof score === 'number' ? score : 0);
    }
  } catch {
    /* keep zeros — honest "idle" rather than a fabricated rate */
  }
  return out;
}

function etaDays(gap: number, weeklyGain: number): number | null {
  if (weeklyGain <= 0 || gap <= 0) return null;
  return Math.max(1, Math.ceil(gap / (weeklyGain / 7)));
}

// mece_ranked_members applies the three scored submissions threshold to
// rows, the eligible population and the viewer's rank before pagination.
export const MIN_SOLVES_TO_RANK = 3;

async function buildView(
  svc: SupabaseClient,
  rows: Array<{ id: string; name: string | null; avatar_url: string | null; points: number; scored_count: number; college_id?: string | null; college_other?: string | null; linkedin_url?: string | null; show_linkedin?: boolean | null }>,
  userId: string,
  myRank: number | null,
  myPoints: number,
  total: number,
  scopeLabel: string,
  collegeNames: Record<string, string>,
): Promise<LeaderboardView> {
  const lbRows: LbRow[] = rows.map((u, i) => ({
    id: u.id,
    name: u.name || 'Aspirant',
    avatar_url: u.avatar_url,
    points: u.points ?? 0,
    rank: i + 1,
    submissions: u.scored_count,
    college: (u.college_id && collegeNames[u.college_id]) || u.college_other || null,
    // Default-visible (opt-out): only hidden when explicitly false or no URL.
    linkedinUrl: (u.show_linkedin !== false && u.linkedin_url) ? u.linkedin_url : null,
    isYou: u.id === userId,
  }));

  if (myRank === null) return { rows: lbRows, you: null, total, scopeLabel };

  // Neighbours for the rivalry strip: smallest points strictly above me, and
  // the largest strictly below me — within this scope.
  let ahead: { id: string; name: string | null; points: number } | null = null;
  let behind: { id: string; name: string | null; points: number } | null = null;
  for (const u of rows) {
    if (u.id === userId) continue;
    const p = u.points ?? 0;
    if (p > myPoints) { if (!ahead || p < ahead.points) ahead = u; }
    else if (p < myPoints) { if (!behind || p > behind.points) behind = u; }
  }

  const gains = await weeklyGainByUser(
    svc,
    [userId, ahead?.id, behind?.id].filter(Boolean) as string[],
  );

  const mkRival = (u: { id: string; name: string | null; points: number } | null): Rival | null => {
    if (!u) return null;
    const gap = Math.abs((u.points ?? 0) - myPoints);
    const wk = gains[u.id] || 0;
    return { name: u.name || 'Aspirant', points: u.points ?? 0, gap, weeklyGain: wk, etaDays: etaDays(gap, wk) };
  };

  const you: YouSummary = {
    rank: myRank,
    points: myPoints,
    total,
    percentile: total > 1 ? Math.max(1, Math.round((myRank / total) * 100)) : null,
    ahead: mkRival(ahead),
    behind: mkRival(behind),
    weeklyGain: gains[userId] || 0,
  };

  return { rows: lbRows, you, total, scopeLabel };
}

/** Resolve college display names for a set of college ids (short_name preferred). */
async function collegeNamesFor(svc: SupabaseClient, ids: Array<string | null | undefined>): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const uniq = Array.from(new Set(ids.filter(Boolean) as string[]));
  if (!uniq.length) return out;
  try {
    const { data } = await svc.from('colleges').select('id, short_name, name').in('id', uniq);
    for (const c of (data as any[]) || []) out[c.id] = c.short_name || c.name;
  } catch { /* names are nice-to-have */ }
  return out;
}

/** ALL-INDIA leaderboard (top `limit`) + the viewer's true global rank. */
export async function getAllTimeLeaderboard(
  svc: SupabaseClient,
  userId: string,
  limit = 50,
  /**
   * MARKETS (0070): each market has its own board. 'IN' = India accounts
   * (incl. not-yet-stamped); 'US' = US + Europe accounts. Default 'IN'.
   */
  market: ContentMarket = 'IN',
): Promise<LeaderboardView> {
  // Over-fetch: the solve gate drops users below it, so pull a generous pool and
  // gate/slice down to `limit` qualifying rows (gated-out users sit at the tail).
  const poolSize = Math.max(limit * 4, 200);
  // Demo/showcase accounts are seeded with a Pro-level history and would
  // otherwise land at the top of the national board. Excluded from the pool,
  // the headcount, AND the rank maths so all three agree.
  const demoIds = await getDemoUserIdsCached();
  const excl = notInList(demoIds);
  // GUEST MODE (0045): guests are excluded in SQL with .eq('is_guest', false).eq('is_admin', false),
  // NOT by materialising their ids the way demo accounts are. There are two
  // demo accounts; guests are unbounded. Feeding them through notInList() would
  // inline every guest uuid into a PostgREST `not.in.(…)` string on every
  // dashboard render for every user — a query that grows without limit until it
  // takes the board down. Keep demo ids materialised (2 rows) and guests in SQL.
  // DEPLOY ORDER: 0045 must run BEFORE this ships, or `is_guest` does not exist
  // and these queries error (unlike getDemoUserIdsCached, a column filter
  // cannot fail open).
  const scope = <Q,>(q: Q, scoped: boolean): Q => (scoped ? scopeUsersToMarket(q, market) : q);
  const poolQ = (scoped: boolean) => {
    const q = scope(svc.from('mece_ranked_members').select('id, name, avatar_url, points, college_id, college_other, linkedin_url, show_linkedin, scored_count').eq('is_guest', false).eq('is_admin', false), scoped).order('points', { ascending: false }).limit(poolSize);
    return excl ? q.not('id', 'in', excl) : q;
  };
  const totalQ = (scoped: boolean) => {
    const q = scope(svc.from('mece_ranked_members').select('id', { count: 'exact', head: true }).eq('is_guest', false).eq('is_admin', false), scoped);
    return excl ? q.not('id', 'in', excl) : q;
  };
  const [{ data: poolRows }, meRes, totalRes] = await Promise.all([
    runMarketScoped(market, poolQ),
    svc.from('mece_ranked_members').select('points').eq('id', userId).maybeSingle(),
    runMarketScoped(market, totalQ),
  ]);
  const pool = (poolRows as any[]) || [];
  const rows = pool.slice(0, limit);
  const myPoints = (meRes.data as any)?.points ?? 0;
  const aboveQ = (scoped: boolean) => {
    const q = scope(svc
      .from('mece_ranked_members').select('id', { count: 'exact', head: true }).eq('is_guest', false).eq('is_admin', false), scoped).gt('points', myPoints);
    return excl ? q.not('id', 'in', excl) : q;
  };
  const { count: aboveCount } = await runMarketScoped(market, aboveQ);
  const myRank = meRes.data && aboveCount != null ? aboveCount + 1 : null;
  const total = totalRes.count ?? rows.length;
  const collegeNames = await collegeNamesFor(svc, rows.map((r) => r.college_id));
  return buildView(svc, rows, userId, myRank, myPoints, total, market === 'US' ? 'US & Europe' : 'All India', collegeNames);
}

/** COHORT leaderboard — everyone at the viewer's college. */
export async function getCohortLeaderboard(
  svc: SupabaseClient,
  userId: string,
  limit = 50,
): Promise<{ view: LeaderboardView | null; collegeName: string | null }> {
  const [{ data: me }, eligible] = await Promise.all([
    svc.from('users').select('points, college_id').eq('id', userId).maybeSingle(),
    svc.from('mece_ranked_members').select('id').eq('id', userId).maybeSingle(),
  ]);
  const collegeId = (me as any)?.college_id;
  if (!collegeId) return { view: null, collegeName: null };

  let collegeName: string | null = null;
  try {
    const { data: c } = await svc.from('colleges').select('short_name, name').eq('id', collegeId).maybeSingle();
    collegeName = (c as any)?.short_name || (c as any)?.name || null;
  } catch { /* label only */ }

  const poolSize = Math.max(limit * 4, 200);
  const demoIds = await getDemoUserIdsCached();
  const excl = notInList(demoIds);
  // GUEST MODE (0045) — see the note in getAllTimeLeaderboard. Same reasoning:
  // guests filtered in SQL, demo accounts materialised.
  const poolQ = svc.from('mece_ranked_members').select('id, name, avatar_url, points, college_id, college_other, linkedin_url, show_linkedin, scored_count').eq('college_id', collegeId).eq('is_guest', false).eq('is_admin', false)
    .order('points', { ascending: false }).limit(poolSize);
  const totalQ = svc.from('mece_ranked_members').select('id', { count: 'exact', head: true }).eq('college_id', collegeId).eq('is_guest', false).eq('is_admin', false);
  const [{ data: poolRows }, totalRes] = await Promise.all([
    excl ? poolQ.not('id', 'in', excl) : poolQ,
    excl ? totalQ.not('id', 'in', excl) : totalQ,
  ]);
  const pool = (poolRows as any[]) || [];
  const rows = pool.slice(0, limit);
  const myPoints = (me as any)?.points ?? 0;
  const aboveQ = svc
    .from('mece_ranked_members').select('id', { count: 'exact', head: true }).eq('college_id', collegeId).eq('is_guest', false).eq('is_admin', false).gt('points', myPoints);
  const { count: aboveCount } = await (excl ? aboveQ.not('id', 'in', excl) : aboveQ);
  const myRank = eligible.data && aboveCount != null ? aboveCount + 1 : null;
  const total = totalRes.count ?? rows.length;
  const collegeNames = await collegeNamesFor(svc, rows.map((r) => r.college_id));
  const view = await buildView(svc, rows, userId, myRank, myPoints, total, collegeName || 'Your college', collegeNames);
  return { view, collegeName };
}
