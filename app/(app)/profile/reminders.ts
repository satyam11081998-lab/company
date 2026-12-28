'use server';

import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { recordConsent } from '@/lib/crm/server/privacy';
import { blocklistHash } from '@/lib/crm/server/blocklist';
import { reminderNotice } from '@/lib/lifecycle/notice';

async function context(){
  const {data:{user}}=await createClient().auth.getUser();
  if(!user?.email || user.is_anonymous || !user.email_confirmed_at)return null;
  const db=createServiceClient();
  const email=user.email.trim().toLowerCase();
  const hash=blocklistHash(email);
  const [contact,account,ledger,blocked]=await Promise.all([
    db.from('crm_records').select('id,data,locked').eq('module','contacts').eq('mece_user_id',user.id)
      .is('deleted_at',null).is('merged_into',null).maybeSingle(),
    db.from('users').select('email,marketing_opt_out,is_guest,is_admin,is_demo').eq('id',user.id).maybeSingle(),
    db.from('crm_consents').select('record_id,status,notice_version').eq('purpose','marketing').eq('email_hash',hash)
      .order('created_at',{ascending:false}).limit(1).maybeSingle(),
    db.from('crm_blocklist').select('email_hash').eq('email_hash',hash).maybeSingle(),
  ]);
  const rec=contact.data,u=account.data;
  if(contact.error || account.error || ledger.error || blocked.error || !rec || !u || u.is_guest ||
    u.is_admin || u.is_demo || rec.data?.mece_internal || rec.locked?.kind==='dpdp_restricted' ||
    String(rec.data?.email).trim().toLowerCase()!==email || u.email?.trim().toLowerCase()!==email)return null;
  const given=ledger.data?.record_id===rec.id && ledger.data?.status==='given';
  const enabled=given && !u.marketing_opt_out && !rec.data.email_opt_out && rec.data.consent_marketing==='Given';
  return {db,email,rec,userId:user.id,enabled,blocked:!!blocked.data};
}

export async function reminderPreference(){
  try{
    const c=await context();
    if(!c || c.blocked)return null;
    return c.enabled;
  }catch{return null;}
}

export async function saveReminderPreference(allow:boolean){
  if(typeof allow!=='boolean')return null;
  try{
    const c=await context();
    if(!c || (allow && c.blocked))return null;
    const {db,rec,email,userId}=c;
    if(c.enabled===allow)return allow;
    // Suspend delivery first. An interrupted change must never enable new mail.
    const hold=await db.from('users').update({marketing_opt_out:true}).eq('id',userId).select('id').single();
    if(hold.error || !hold.data)return null;
    await recordConsent(db,{recordId:rec.id,email,purpose:'marketing',status:allow?'given':'withdrawn',
      channel:'in_app',notice:reminderNotice,noticeVersion:'practice-v1',evidence:{surface:'profile',choice:allow?'opt-in':'withdraw'}});
    const sync=await db.rpc('crm_merge_data',{p_rows:[{id:rec.id,data:allow?
      {consent_marketing:'Given',data_basis:'Consent',email_opt_out:false}:{consent_marketing:'Withdrawn',email_opt_out:true}}]});
    if(sync.error)return null;
    if(allow){
      const result=await db.from('users').update({marketing_opt_out:false}).eq('id',userId).eq('marketing_opt_out',true).select('id').single();
      if(result.error || !result.data)return null;
    }
    return reminderPreference();
  }catch{return null;}
}
