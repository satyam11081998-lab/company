import { SupabaseClient } from '@supabase/supabase-js';
import { formatDistanceToNowStrict } from 'date-fns';
import { getDemoUserIdsCached, notInList } from './demo-users';
import type { ContentMarket } from '@/lib/market';
import { runMarketScoped, scopeUsersToMarket } from '@/lib/market-db';

export interface TapeEvent {
  who: string;
  what: string;
  where: string;
  tone: 'red' | 'amber' | 'green' | 'navy';
  t: string;
}

export async function getCohortActivity(
  supabase: SupabaseClient,
  /** MARKETS (0070): the tape shows the viewer's own market only. */
  market: ContentMarket = 'IN',
): Promise<TapeEvent[]> {
  // Query recent global submissions
  // Demo/showcase accounts are filtered out — the live tape is social proof,
  // so it must only ever show real aspirants.
  const excl = notInList(await getDemoUserIdsCached());
  // GUEST MODE (0045): guests solve the daily pair, so their submissions would
  // otherwise flow straight into the public tape. Filtered on the JOINED users
  // row — the embed is already `!inner`, which is what makes an embedded-column
  // filter actually restrict the parent rows (a plain `users(...)` embed would
  // make .eq('users.is_guest', …) a silent no-op).
  const build = (scoped: boolean) => {
    const base = supabase
      .from('submissions')
      .select(`
        id,
        score,
        created_at,
        user_id,
        users!inner(name, is_guest),
        cases(title, type)
      `)
      .eq('ranked', true)
      .eq('users.is_guest', false).eq('users.is_admin', false);
    const q = (scoped ? scopeUsersToMarket(base, market, 'users') : base)
      .order('created_at', { ascending: false })
      .limit(10);
    return excl ? q.not('user_id', 'in', excl) : q;
  };
  const { data, error } = await runMarketScoped(market, build);

  if (error || !data) return [];

  return data.map((sub: any) => {
    // PII rule: e.g. "Arjun Reddy" -> "arjun.r"
    const rawName = sub.users?.name || 'anonymous';
    const parts = rawName.toLowerCase().split(' ');
    const who = parts.length > 1 ? `${parts[0]}.${parts[1][0]}` : parts[0];

    const isGuesstimate = sub.cases?.type === 'guesstimate';
    const score = sub.score;

    let what = 'completed a case';
    let tone: TapeEvent['tone'] = 'navy';
    
    if (score !== null) {
      if (score >= 85) {
        what = `scored ${score}`;
        tone = 'green';
      } else if (score >= 70) {
        what = `scored ${score}`;
        tone = 'amber';
      } else {
        what = `scored ${score}`;
        tone = 'navy';
      }
    } else if (isGuesstimate) {
      what = 'solved a guesstimate';
      tone = 'navy';
    }

    const where = sub.cases?.title || 'Unknown Case';

    const date = new Date(sub.created_at);
    let t = formatDistanceToNowStrict(date);
    t = t.replace(' seconds', 's').replace(' second', 's')
         .replace(' minutes', 'm').replace(' minute', 'm')
         .replace(' hours', 'h').replace(' hour', 'h')
         .replace(' days', 'd').replace(' day', 'd') + ' ago';

    return { who, what, where, tone, t };
  });
}
