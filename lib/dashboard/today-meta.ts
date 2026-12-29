import { SupabaseClient } from '@supabase/supabase-js';

export interface TodayMeta {
  casePick: {
    id: string;
    title: string;
    cluster: string;
    difficulty: string;
    minutes: number;
    firm: string;
    round: string;
    pointsReward: number;
    streakBoost: number;
  } | null;
}

export async function getTodayMeta(
  supabase: SupabaseClient, 
  dailyCaseId?: string | null
): Promise<TodayMeta> {
  if (!dailyCaseId) return { casePick: null };

  const { data: c } = await supabase
    .from('cases')
    .select('id, title, difficulty, skill_cluster, interview_meta')
    .eq('id', dailyCaseId)
    .single();

  if (!c) return { casePick: null };

  // Only show a firm and round when the case actually specifies them.
  const meta = (c.interview_meta || {}) as {
    firm?: string;
    round?: string;
    est_minutes?: number;
    points_reward?: number;
  };
  return {
    casePick: {
      id: c.id,
      title: c.title,
      cluster: c.skill_cluster ?? '',
      difficulty: c.difficulty ?? 'medium',
      minutes: meta.est_minutes ?? 25,
      firm: meta.firm ?? '',
      round: meta.round ?? '',
      pointsReward: meta.points_reward ?? 85,
      // No data-model field for streak boost yet; mirror the design value until
      // a real boost rule lands in a later phase.
      streakBoost: 25,
    },
  };
}
