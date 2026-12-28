import type { Contact } from './learning-metrics';

const day=86400000;
export type Member={id:string;created_at:string;marketing_opt_out:boolean|null;subscription_tier:string;
  subscription_started_at:string|null;subscription_expires_at:string|null};
export type OpenAttempt={user_id:string;created_at:string};
export type Ticket={uid:string|null;contact:string|null;status:string|null;owner_id:string|null};
export type Permission={record_id:string;created_at:string;status:string};
export type Signals={
  members:Member[];active:OpenAttempt[];cases:Ticket[];permissions:Permission[];
  recent:{record_id:string|null}[];
};
type Practice={users:Map<string,Contact>;history:Map<string,number[]>};

// In priority order. A student may qualify for several paths but enters one
// preview at most. This module has no access to addresses or delivery APIs.
const journeys=[
  ['Renewal','Active plan ends within five days','Review access and expiry','Same-tier payment by day 7 after expiry'],
  ['Paid onboarding','First week of active access','Show a paid practice feature','First completed session on the plan'],
  ['Resume practice','Unfinished session from 1 to 7 days ago','Resume the saved session','That session submitted within 48 hours'],
  ['First attempt','Signed up 24 to 48 hours ago without a submission','Start a short guided case','First submission within 48 hours'],
  ['Second practice day','First and only submission 1 to 7 days ago','Practise the same skill on a new question','Second practice day within 7 days of the first'],
  ['Return to practice','Last submission 14 to 30 days ago','Revisit a previous approach','New submission within 7 days'],
  ['Practice habit','Free account with repeat practice on distinct days in the past week','Suggest a different topic','Practice on a third day within 7 days'],
] as const;

export function journeyPaths(u:Member,h:number[],latest:number,now:number) {
    const age=(now-Date.parse(u.created_at))/day;
    const start=(now-Date.parse(u.subscription_started_at||''))/day;
    const remaining=(Date.parse(u.subscription_expires_at||'')-now)/day;
    const paid=['pro','lite'].includes(u.subscription_tier) && remaining>0;
    const free=u.subscription_tier==='free';
    const last=h[h.length-1]||0;
    const idle=(now-last)/day;
    const paused=(now-latest)/day;
    const dates=new Set(h.filter(t=>t>=now-7*day).map(t=>Math.floor((t+19800000)/day)));
    // Do not interrupt an active session, even when another window is open.
    if(paused<1 || idle<1)return [];
    return [paid && remaining<=5,paid && start>=0 && start<7,
      latest>last && paused>=1 && paused<=7,
      !h.length && age>=1 && age<2 && !latest,
      h.length===1 && idle<7 && idle>=1,
      !!last && idle>=14 && idle<=30,free && dates.size>=2];
}

function group(uid:string){
  // Stable for the same account across refreshes and row order changes.
  let bucket=0;
  for(const ch of 'practice-preview-1/'+uid) bucket=(Math.imul(31,bucket)+ch.charCodeAt(0))>>>0;
  return bucket%100;
}
export function journeyPreview(practice:Practice, signals:Signals, now:number){
  const members=new Map(signals.members.map(m=>[m.id,m]));
  const tickets=signals.cases.filter(c=>!['Closed','Resolved'].includes(c.status||''));
  const uids=new Set(tickets.map(t=>t.uid).filter(Boolean));
  const contacts=new Set(tickets.map(t=>t.contact).filter(Boolean));
  const recent=new Set(signals.recent.map(m=>m.record_id));
  const attempts=new Map<string,number>();
  for(const r of signals.active){
    const t=Date.parse(r.created_at);
    if(t<=now)attempts.set(r.user_id,Math.max(attempts.get(r.user_id)||0,t));
  }
  const permission=new Map<string,{at:number;ok:boolean}>();
  for(const r of signals.permissions){
    const last=permission.get(r.record_id);
    const time=Date.parse(r.created_at);
    const at=Number.isFinite(time)?time:Infinity;
    if(!last || at>=last.at) permission.set(r.record_id,{at,ok:at!==Infinity && at!==last?.at && r.status==='given'});
  }
  const rows=journeys.map(([name,trigger,action,measure])=>({name,trigger,action,measure,matched:0,held:0,control10:0,control20:0}));
  const held={support:0,optOut:0,consent:0,cooldown:0};
  let overlap=0,unavailable=0,unmatched=0;
  for(const [uid,c] of practice.users){
    const u=members.get(uid);
    if(!u || !Number.isFinite(Date.parse(u.created_at)) || Date.parse(u.created_at)>now){unavailable++;continue;}
    const paths=journeyPaths(u,practice.history.get(uid)||[],attempts.get(uid)||0,now);
    const index=paths.indexOf(true);
    if(index<0){unmatched++;continue;}
    if(paths.filter(Boolean).length>1)overlap++;
    const row=rows[index];
    row.matched++;
    const reason=uids.has(uid)||contacts.has(c.id)?'support':
      u.marketing_opt_out!==false || c.optOut!=='false' || c.restricted==='dpdp_restricted'?'optOut':
      c.basis!=='Consent' || c.consent!=='Given' || !permission.get(c.id)?.ok?'consent':
      recent.has(c.id)?'cooldown':null;
    if(reason){held[reason]++;row.held++;continue;}
    const bucket=group(uid);
    if(bucket<10)row.control10++;
    if(bucket<20)row.control20++;
  }
  return {rows,held,overlap,unavailable,unmatched,open:tickets.length,unassigned:tickets.filter(t=>!t.owner_id).length};
}
