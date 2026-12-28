/**
 * Who gets which lifecycle email.
 *
 * Segmentation is DETERMINISTIC — plain SQL reads and set arithmetic, no model
 * call. That is deliberate: a model asked "why did this person leave?" from a
 * row count will invent a reason, and an invented reason produces a worse email
 * than the honest one ("you started this and didn't finish"). The behaviour is
 * the message.
 *
 * At MECE's scale the pool is fetched and classified in memory, the same way
 * admin/email-actions.ts does it. Revisit with SQL if the base grows large.
 *
 * Server-only.
 */
import { createServiceClient } from '@/lib/supabase/service';
import { contentMarketOf, type ContentMarket } from '@/lib/market';

export interface LifecycleUser {
  id: string;
  email: string;
  name: string | null;
  market: ContentMarket;
  createdAt: string | null;
  tier: string;
}

import { fetchAll } from '@/lib/crm/server/db';
import { journeyPaths, type Member } from '@/lib/crm/journeys';
export const kinds=['renewal','plan_start','abandoned','never_started','finished','returning','habit'] as const;
export type NudgeKind=typeof kinds[number];

export interface NudgeTarget {
  user:LifecycleUser;
  kind:NudgeKind;
  caseId:string|null;
  caseTitle:string|null;
  score:null|number;
  daysAgo:number;
  peers?:number;
  event?:string;
}

const day=86400000;
type Account=Member & {market:string;email:string;name:string|null};
type Event={user_id:string;case_id:string;created_at:string;id:string};
type Task={id:string;title:string;market:string};
type Recent={to_email:string;source_id:string;sent_at:string};
export type AudienceRows={peerIds?:ReadonlySet<string>;users:Account[];sessions:Event[];submissions:Event[];tasks:Task[];recent:Recent[]};

// A partial read must never turn an existing learner into a new signup.
async function complete<T>(query:(opts?:{count:'exact'})=>any) {
  const result=await fetchAll<T>(opts=>query(opts).order('id'),50000);
  if(result.truncated || result.total!==result.rows.length)throw Error('Incomplete email audience');
  return result.rows;
}
const userOf=(u:Account):LifecycleUser=>({
  id:u.id,email:u.email.trim().toLowerCase(),name:u.name,market:contentMarketOf(u.market),
  tier:u.subscription_tier,createdAt:u.created_at,
});
async function accounts(market:ContentMarket) {
  const db=createServiceClient();
  const contacts=await complete<{mece_user_id:string}>(o=>db.from('crm_records').select('mece_user_id',o)
    .eq('module','contacts').is('deleted_at',null).is('merged_into',null)
    .eq('data->>consent_marketing','Given').eq('data->>data_basis','Consent')
    .eq('data->>email_opt_out','false').eq('data->>mece_internal','false'));
  const ids=new Set(contacts.map(c=>c.mece_user_id));
  if(!ids.size)return [];
  const accounts=await complete<Account>(o=>db.from('users').select('id,email,name,market,created_at,subscription_tier,subscription_started_at,subscription_expires_at,marketing_opt_out',o)
    .eq('marketing_opt_out',false).eq('is_guest',false).eq('is_admin',false).eq('is_demo',false));
  return accounts.filter(u=>ids.has(u.id) && u.email && contentMarketOf(u.market)===market);
}
export async function optedInUsers(market:ContentMarket) {
  return (await accounts(market)).map(userOf);
}

export function classify(rows:AudienceRows,market:ContentMarket,now:number,cooldown=21){
  const tasks=new Map(rows.tasks.filter(t=>contentMarketOf(t.market)===market).map(t=>[t.id,t]));
  const latest=new Map<string,Event>(),history=new Map<string,Event[]>();
  const peers=new Map<string,Set<string>>();
  for(const s of rows.submissions){
    const t=Date.parse(s.created_at);
    if(!Number.isFinite(t)||t>now)throw Error('Invalid submission date');
    const items=history.get(s.user_id)||[];
    items.push(s);history.set(s.user_id,items);
    if(now-t<=30*day && rows.peerIds?.has(s.user_id) && tasks.has(s.case_id)){
      const people=peers.get(s.case_id)||new Set<string>();
      people.add(s.user_id);peers.set(s.case_id,people);
    }
  }
  for(const a of rows.sessions){
    const prior=latest.get(a.user_id);
    if(!Number.isFinite(Date.parse(a.created_at)) || Date.parse(a.created_at)>now)throw Error('Invalid session date');
    if(!prior || Date.parse(a.created_at)>Date.parse(prior.created_at))latest.set(a.user_id,a);
  }
  const blocked=new Set<string>(),repeated=new Set<string>();
  for(const m of rows.recent){
    const address=m.to_email.trim().toLowerCase();
    const age=now-Date.parse(m.sent_at);
    if(!Number.isFinite(age)||age<day || (age<7*day && kinds.some(k=>'lifecycle:'+k===m.source_id)))blocked.add(address);
    if(age<cooldown*day)repeated.add(address+'|'+m.source_id);
  }
  const out:NudgeTarget[]=[];
  for(const u of rows.users){
    const user=userOf(u);
    if(u.marketing_opt_out!==false || user.market!==market || blocked.has(user.email))continue;
    const sessions=latest.get(u.id);
    const h=(history.get(u.id)||[]).sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at));
    const last=h[h.length-1];
    const times=h.map(s=>Date.parse(s.created_at));
    const active=sessions?Date.parse(sessions.created_at):0;
    const index=journeyPaths(u,times,active,now).indexOf(true);
    const kind=kinds[index];
    if(!kind || repeated.has(user.email+'|lifecycle:'+kind))continue;
    const event=kind==='abandoned'?sessions:kind==='finished'||kind==='returning'||kind==='habit'?last:null;
    const task=event && tasks.get(event.case_id);
    if(kind==='abandoned' && (!task || h.some(s=>s.case_id===task.id && Date.parse(s.created_at)>=active)))continue;
    const stamp=event?.created_at || (kind==='renewal'?u.subscription_expires_at:kind==='plan_start'?u.subscription_started_at:u.created_at);
    if(!stamp)continue;
    // Only public case-level counts, at least ten distinct other submitters. No names or individual scores.
    const others=task && peers.get(task.id);
    const count=others?others.size-Number(others.has(u.id)):0;
    out.push({user,kind,caseId:task?.id||null,caseTitle:task?.title||null,score:null,
      daysAgo:Math.floor(Math.abs(now-Date.parse(stamp))/day),peers:count>=10?count:undefined,event:event?.id||stamp});
  }
  return out.sort((a,b)=>kinds.indexOf(a.kind)-kinds.indexOf(b.kind)||a.daysAgo-b.daysAgo);
}

export async function nudgeTargets(market:ContentMarket,cooldownDays=21):Promise<NudgeTarget[]> {
  const users=await accounts(market);
  if(!users.length)return [];
  const db=createServiceClient();
  const [sessions,submissions,tasks,recent,learners,external]=await Promise.all([
    complete<Event>(o=>db.from('attempts').select('id,user_id,case_id,created_at',o).eq('status','active').is('submission_id',null)),
    complete<Event>(o=>db.from('submissions').select('id,user_id,case_id,created_at',o).not('user_id','is',null)),
    complete<Task>(o=>db.from('cases').select('id,title,market',o).is('owner_id',null).eq('unlisted',false).eq('is_active',true)),
    complete<Recent>(o=>db.from('crm_outbox').select('to_email,source_id,sent_at',o).eq('category','marketing')
      .gte('sent_at',new Date(Date.now()-Math.max(7,cooldownDays)*day).toISOString())),
    complete<{id:string}>(o=>db.from('users').select('id',o)
      .eq('is_guest',false).eq('is_admin',false).eq('is_demo',false)),
    complete<{mece_user_id:string}>(o=>db.from('crm_records').select('mece_user_id',o)
      .eq('module','contacts').is('deleted_at',null).is('merged_into',null).eq('data->>mece_internal','false')),
  ]);
  // Count only distinct, synced learners. Staff, test and guest submissions cannot create social proof.
  const contacts=new Set(external.map(c=>c.mece_user_id));
  const peerIds=new Set(learners.filter(u=>contacts.has(u.id)).map(u=>u.id));
  const ids=new Set(users.map(u=>u.id));
  const active=sessions.filter(a=>ids.has(a.user_id));
  await lastTurns(active);
  return classify({users,peerIds,sessions:active,submissions,tasks,recent},market,Date.now(),cooldownDays);
}

// Use the last student action, never the content. A conversation reopened
// this morning must not receive an abandonment reminder this afternoon.
async function lastTurns(rows:Event[]){
  const db=createServiceClient();
  const byId=new Map(rows.map(r=>[r.id,r]));
  for(let i=0;i<rows.length;i+=100){
    const ids=rows.slice(i,i+100).map(r=>r.id);
    const turns=await complete<{attempt_id:string;created_at:string}>(o=>db.from('attempt_messages')
      .select('attempt_id,created_at',o).in('attempt_id',ids).eq('role','user'));
    for(const t of turns){
      const row=byId.get(t.attempt_id);
      if(row && Date.parse(t.created_at)>Date.parse(row.created_at))row.created_at=t.created_at;
    }
  }
}

export async function stillRelevant(t:NudgeTarget){
  const db=createServiceClient(),uid=t.user.id;
  const [person,sessions,submissions,task]=await Promise.all([
    db.from('users').select('id,email,name,market,created_at,subscription_tier,subscription_started_at,subscription_expires_at,marketing_opt_out')
      .eq('id',uid).single(),
    complete<Event>(o=>db.from('attempts').select('id,user_id,case_id,created_at',o).eq('user_id',uid).eq('status','active').is('submission_id',null)),
    complete<Event>(o=>db.from('submissions').select('id,user_id,case_id,created_at',o).eq('user_id',uid)),
    t.caseId ? db.from('cases').select('id,title,market').eq('id',t.caseId).eq('is_active',true).eq('unlisted',false).is('owner_id',null).single() : null,
  ]);
  if(person.error || !person.data || task?.error)return false;
  await lastTurns(sessions);
  const [f]=classify({users:[person.data],sessions,submissions,tasks:task?.data?[task.data]:[],recent:[]},t.user.market,Date.now());
  return f?.user.email===t.user.email && f.kind===t.kind && f.event===t.event && f.caseId===t.caseId && f.caseTitle===t.caseTitle;
}
