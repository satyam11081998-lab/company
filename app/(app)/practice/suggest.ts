'use server';

import { createClient } from '@/lib/supabase/server';
import { nextPractice, type Format, type Review } from '@/lib/practice/next-practice';

export async function suggestPractice(format:Format) {
  if (format!=='case' && format!=='estimate') throw new Error('Invalid format');
  const db=createClient();
  const {data:{user}}=await db.auth.getUser();
  if (!user || user.is_anonymous) throw new Error('Sign in first');
  const base=db.from('submissions')
    .select('id,breakdown:feedback_json->breakdown,scale:feedback_json->scale,rubric:feedback_json->>rubric,verdict:feedback_json->validity->>verdict')
    .eq('user_id',user.id).eq('ranked',true);
  const q=format==='estimate' ? base.eq('feedback_json->>rubric','guesstimate')
    : base.or('feedback_json->>rubric.is.null,feedback_json->>rubric.neq.guesstimate');
  const {data,error}=await q.order('created_at',{ascending:false}).order('id').limit(5);
  if (error || !data) throw new Error('Reviews unavailable');
  return nextPractice(data as unknown as Review[],format);
}
