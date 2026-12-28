import {campusMetrics,recordedCosts,type CostSettings,type Campus,type Deal} from '../partnerships';
import { journeyPreview, type Signals, type Member, type Permission, type Ticket, type OpenAttempt } from '../journeys';
import { fetchAll } from './db';
import { createServiceClient } from './svc';
import type { CrmContext } from '../types';
import { billingMetrics, learningMetrics, type Contact, type PracticeEvent, type Receipt, type Invoice } from '../learning-metrics';

// Local maps never leave the server. Only the aggregate result is serialised.
export async function learningData(ctx:CrmContext,settings:CostSettings){
  if(!ctx.superAdmin) return null;
  const db=createServiceClient(), now=Date.now();
  const load=async <T,>(table:string,fields:string,filter:(q:any)=>any,order='id')=>{
    const page=await fetchAll<T>(opts=>filter(db.from(table).select(fields,opts)).order(order),50000);
    if(page.truncated || page.total!==page.rows.length) throw new Error('Incomplete read');
    return page.rows;
  };
  const records=(q:any)=>q.is('deleted_at',null).is('merged_into',null);
  type Extra = Pick<Receipt,'user_id'|'created_at'|'amount_paise'|'razorpay_payment_id'>;
  const hasRef=(q:any)=>q.not('razorpay_payment_id','is',null);
  const [contacts,events,payments,invoices,periods,sync,decks,vault,voice]=await Promise.all([
    load<Contact>('crm_records','id,uid:mece_user_id,cached:data->>mece_cases_solved,cost:data->>mece_ai_cost_usd,account:data->>account_id,consent:data->>consent_marketing,optOut:data->>email_opt_out,basis:data->>data_basis,restricted:locked->>kind',
      q=>records(q).eq('module','contacts').eq('data->>mece_internal','false').not('data->>mece_signed_up_at','is',null)),
    load<PracticeEvent>('submissions','user_id,created_at',q=>q.not('user_id','is',null)),
    load<Receipt>('payments','user_id,tier,currency,status,amount_paise,paid_at,created_at,razorpay_payment_id',q=>q.in('status',['paid','refunded'])),
    load<Invoice>('crm_records','ref:data->>payment_ref,currency:data->>currency,value:data->>grand_total,status:data->>status',q=>records(q).eq('module','invoices')),
    load<{razorpay_payment_id:string;period:string}>('coupon_redemptions','razorpay_payment_id,period',q=>q.not('razorpay_payment_id','is',null),'razorpay_payment_id'),
    db.from('crm_sync_runs').select('finished_at').is('error',null).not('finished_at','is',null).order('finished_at',{ascending:false}).limit(1),
    load<Extra>('deck_purchases','user_id,created_at,amount_paise,razorpay_payment_id',hasRef),
    load<Extra>('skeleton_access','user_id,created_at:granted_at,amount_paise,razorpay_payment_id',hasRef,'user_id'),
    load<Extra>('realtime_purchases','user_id,created_at,amount_paise,razorpay_payment_id',hasRef,'razorpay_payment_id'),
  ]);
  // Match the existing invoice sources. A receipt that occurs in multiple
  // sources is reconciled once and flagged for investigation.
  const extra=[...decks,...vault,...voice].map(row=>({...row,tier:'addon',status:'paid',paid_at:null,currency:'INR'}));
  const practice=learningMetrics(contacts,events,now);
  const terms=new Map<string,string>();
  for(const {razorpay_payment_id:ref,period} of periods){
    terms.set(ref,terms.has(ref) && terms.get(ref)!==period ? 'ambiguous' : period);
  }
  const billing=billingMetrics([...payments,...extra],invoices,terms,new Set(practice.users.keys()),now);
  async function previews() {
    const cutoff=(days:number)=>new Date(now-days*86400000).toISOString();
    const [members,active,cases,permissions,recent]=await Promise.all([
      load<Member>('users','id,created_at,marketing_opt_out,subscription_tier,subscription_started_at,subscription_expires_at',
        q=>q.eq('is_guest',false).eq('is_admin',false).eq('is_demo',false)),
      load<OpenAttempt>('attempts','user_id,created_at',q=>q.eq('status','active').is('submission_id',null).gte('created_at',cutoff(7))),
      load<Ticket>('crm_records','uid:mece_user_id,contact:data->>contact_id,status:data->>status,owner_id',
        q=>records(q).eq('module','cases')),
      load<Permission>('crm_consents','record_id,created_at,status',q=>q.eq('purpose','marketing')),
      load<Signals['recent'][number]>('crm_outbox','record_id',q=>q.eq('category','marketing').gte('sent_at',cutoff(1))),
    ]);
    return journeyPreview(practice,{members,active,cases,permissions,recent},now);
  }
  async function campuses() {
    const [schools,deals]=await Promise.all([
      load<Campus>('crm_records','id,owner_id',q=>records(q).eq('module','accounts').eq('data->>account_type','College / B-school')),
      load<Deal>('crm_records','owner_id,account:data->>account_id,stage:data->>stage,closing:data->>closing_date',
        q=>records(q).eq('module','deals').eq('data->>pipeline','Campus partnerships (B2B)')),
    ]);
    return campusMetrics(practice,schools,deals,now);
  }
  const [journeys,campus]=await Promise.all([previews().catch(()=>null),campuses().catch(()=>null)]);
  const costs=recordedCosts(practice.users,[...payments,...extra],settings,now);
  return {journeys,campus,costs,at:new Date(now).toISOString(),synced:sync.data?.[0]?.finished_at || null,practice:practice.summary,billing};
}
