import type { SupabaseClient } from '@supabase/supabase-js';
import { blocklistHash } from '@/lib/crm/server/blocklist';
import { readLifecycleSettings } from './settings';

const DAY = 86_400_000;
export const DRAFT_TTL = DAY;
export function draftExpired(created: string, now = Date.now()) {
  const age = now - Date.parse(created);
  return !Number.isFinite(age) || age < 0 || age >= DRAFT_TTL;
}

export type DeliveryCheck = {
  test?: boolean;
  practiceReminder?: boolean;
  recordId?: string | null;
  userId?: string | null;
  created?: string;
};

export const addressKey = (s: string) => s.trim().toLowerCase();
const literal = (s: string) => s.replace(/[\\%_]/g, '\\$&');

// A null result is the only permission to deliver. Read the current settings,
// identity and purpose ledger again at delivery, even for an approved draft.
export async function marketingHold(db: SupabaseClient, to: string, check: DeliveryCheck = {}): Promise<string | null> {
  const email = addressKey(to);
  if (email.includes('*') || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) return 'Invalid destination';
  if (check.created !== undefined && draftExpired(check.created)) return 'Draft expired. Generate a fresh preview.';
  try {
    const s = await readLifecycleSettings();
    if (s.mode === 'off') return 'Marketing is off';
    if (check.test && addressKey(s.testEmail) !== email) return 'Test address changed';
    if (!check.test && s.mode !== 'auto') return 'Manual mode allows explicit test mail only';
    const hash = blocklistHash(email);
    const block = await db.from('crm_blocklist').select('email_hash').eq('email_hash', hash).maybeSingle();
    if (block.error || block.data) return 'Address blocked or blocklist unavailable';
    if (check.test) return null;

    const [person, ledger, account] = await Promise.all([
      db.from('crm_records').select('id,mece_user_id,data,locked').in('module',['contacts','leads'])
        .is('deleted_at',null).is('merged_into',null).ilike('data->>email',literal(email)).maybeSingle(),
      db.from('crm_consents').select('record_id,status,created_at,notice_version').eq('purpose','marketing').eq('email_hash',hash)
        .order('created_at',{ascending:false}).limit(2),
      db.from('users').select('id,marketing_opt_out,is_guest,is_admin,is_demo').ilike('email',literal(email)).maybeSingle(),
    ]);
    const rec = person.data;
    if (person.error || !rec || !rec.data || (check.recordId && check.recordId !== rec.id)) return 'Missing, changed or ambiguous CRM contact';
    if (rec.locked?.kind === 'dpdp_restricted' || rec.data.email_opt_out || rec.data.mece_internal) return 'Contact is excluded';
    const latest = ledger.data?.[0];
    if (ledger.error || !latest || latest.status !== 'given' || latest.record_id !== rec.id ||
        latest.created_at === ledger.data?.[1]?.created_at || rec.data.consent_marketing !== 'Given' || rec.data.data_basis !== 'Consent')
      return 'Current marketing consent is unverified';
    if(latest.notice_version==='practice-v1' && !check.practiceReminder)return 'Permission only covers practice reminders';
    if(check.practiceReminder && (!s.nudgesOn || !check.userId))return 'Practice reminders unavailable';
    const user = account.data;
    if (account.error || (rec.mece_user_id || null) !== (user?.id || null) || (check.userId && check.userId !== user?.id)
        || (user && (user.marketing_opt_out !== false || user.is_guest || user.is_admin || user.is_demo))) return 'Account unavailable or excluded';
    const now = Date.now();
    const day = Math.floor((now + 19800000)/DAY)*DAY - 19800000;
    const [support, recent, cap, today] = await Promise.all([
      db.from('crm_records').select('data->>status').eq('module','cases').is('deleted_at',null)
        .or('data->>contact_id.eq.' + rec.id + (user ? ',mece_user_id.eq.' + user.id : '')),
      db.from('crm_outbox').select('id').eq('category','marketing').ilike('to_email',literal(email))
        .gte('sent_at',new Date(now-DAY).toISOString()).limit(1),
      db.from('crm_settings').select('value').eq('key','outbox.daily_cap').maybeSingle(),
      db.from('crm_outbox').select('id',{count:'exact',head:true}).gte('sent_at',new Date(day).toISOString()),
    ]);
    if (support.error || !support.data || support.data.some(c => !['Resolved','Closed'].includes(c.status))) return 'Open or unverified support case';
    if (recent.error || !recent.data || recent.data.length) return 'Marketing cooldown or send history unavailable';
    const limit = Number(cap.data?.value?.n ?? 300);
    if (cap.error || today.error || today.count == null || !Number.isFinite(limit) || today.count >= Math.min(5000,limit)) return 'Daily cap or usage unavailable';
    return null;
  } catch {
    return 'Eligibility could not be verified';
  }
}

export async function quarantineExpired(db: SupabaseClient) {
  const {data,error} = await db.from('crm_outbox')
    .update({status:'suppressed',status_reason:'Expired after 24 hours. Regenerate and review before sending.'})
    .eq('category','marketing').in('status',['pending','approved'])
    .lte('created_at',new Date(Date.now()-DRAFT_TTL).toISOString()).select('id');
  if (error) throw error;
  return data?.length ?? 0;
}
