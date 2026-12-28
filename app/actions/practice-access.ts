'use server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { acceptVisit, validCode } from '@/lib/friend-invite';
import { reportServerIncident } from '@/lib/server-incidents';

export async function practiceAccess(caseId?: string) {
  const { data: { user } } = await createClient().auth.getUser();
  if (!user) return null;
  const db = createServiceClient();
  if (!user.is_anonymous && user.email_confirmed_at) {
    await acceptVisit(user.id).catch(e => reportServerIncident('/api/onboarding/complete','POST','partial','Attach invitation',e));
  }
  const [balance, active, order] = await Promise.all([
    db.rpc('mece_learning_balance', { p_user_id: user.id }).single(),
    caseId && validCode(caseId) ? db.from('attempts').select('id').eq('user_id',user.id)
      .eq('case_id',caseId).eq('teaching_policy','coached').eq('status','active').limit(1).maybeSingle() : null,
    !caseId ? db.from('mece_friend_orders').select('plan').eq('user_id',user.id).maybeSingle() : null,
  ]);
  if (balance.error || !balance.data || active?.error || order?.error) return null;
  const row = balance.data as { used: number; remaining: number; bonus: number; friend_offer: boolean; waiting: boolean };
  return { ...row, resume: !!active?.data, plan: row.friend_offer ? order?.data?.plan as string || null : null };
}

export async function makeInvite() {
  const { data: { user } } = await createClient().auth.getUser();
  if (!user || user.is_anonymous || !user.email_confirmed_at) return null;
  const db = createServiceClient();
  const { data: profile } = await db.from('users').select('is_admin,is_demo,is_guest').eq('id', user.id).single();
  if (!profile || profile.is_admin || profile.is_demo || profile.is_guest) return null;
  const { error } = await db.from('mece_invites').upsert({ user_id: user.id }, { onConflict: 'user_id', ignoreDuplicates: true });
  if (error) return null;
  const { data } = await db.from('mece_invites').select('code').eq('user_id',user.id).single();
  return data?.code ? 'https://www.mece.in/join/' + data.code : null;
}
