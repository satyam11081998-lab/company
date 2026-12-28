import type {Contact,Receipt} from './learning-metrics';

export type Campus={id:string;owner_id:string|null};
export type Deal={account:string|null;stage:string|null;owner_id:string|null;closing:string|null};
export type CostSettings={feePct:number;usdInr:number};

// Summarise adoption separately from actual partnership deals. No student lists
// or institution names cross the server boundary.
export function campusMetrics(practice:{users:Map<string,Contact>;history:Map<string,number[]>},
  campuses:Campus[],deals:Deal[],now:number) {
  const byCampus=new Map(campuses.map(c=>[c.id,{members:0,active:0,returning:0}]));
  let linked=0,active=0,returning=0;
  const day=86400000;
  for(const [uid,c] of practice.users){
    const group=c.account && byCampus.get(c.account);
    if(!group)continue;
    linked++;group.members++;
    const visits=new Set((practice.history.get(uid)||[]).filter(t=>t>=now-30*day && t<=now).map(t=>Math.floor((t+19800000)/day)));
    if(visits.size){group.active++;active++;}
    if(visits.size>1){group.returning++;returning++;}
  }
  const live=deals.filter(d=>d.stage!=='closed_won' && d.stage!=='closed_lost');
  const covered=new Set(deals.map(d=>d.account));
  const today=new Date(now+19800000).toISOString().slice(0,10);
  return {campuses:campuses.length,linked,active,returning,
    withActivity:[...byCampus.values()].filter(g=>g.active>0).length,
    explore:[...byCampus].filter(([id,g])=>g.returning>=3 && !covered.has(id)).length,
    unassigned:campuses.filter(c=>!c.owner_id).length,
    open:live.length,pilots:live.filter(d=>d.stage==='demo_pilot').length,
    won:deals.filter(d=>d.stage==='closed_won').length,lost:deals.filter(d=>d.stage==='closed_lost').length,
    followUp:live.filter(d=>!d.owner_id || !d.account || !byCampus.has(d.account) || !d.closing || d.closing<today).length};
}

// Compare like with like. Exclude mixed-currency accounts and the whole
// account if any of its receipts is ambiguous. No provider calls or prices.
export function recordedCosts(users:Map<string,Contact>,rows:Receipt[],settings:CostSettings,now:number){
  const revenue=new Map<string,number>(),seen=new Map<string,string>(),excluded=new Set<string>();
  for(const r of rows){
    const uid=r.user_id;
    if(!users.has(uid) || !['paid','refunded'].includes(r.status))continue;
    const ref=r.razorpay_payment_id?.trim(),time=Date.parse(r.paid_at||r.created_at);
    if(!ref || r.status==='refunded' || r.currency!=='INR' || !Number.isSafeInteger(r.amount_paise)
      || r.amount_paise<=0 || !Number.isFinite(time) || time>now)excluded.add(uid);
    if(ref){
      const prior=seen.get(ref);
      if(prior){excluded.add(uid);excluded.add(prior);}
      seen.set(ref,uid);
    }
    if(r.status==='paid')revenue.set(uid,(revenue.get(uid)||0)+r.amount_paise);
  }
  let n=0,paise=0,ai=0,zero=0;
  for(const [uid,total] of revenue){
    const usd=users.get(uid)?.cost;
    if(excluded.has(uid) || !usd?.trim() || !Number.isFinite(Number(usd)) || Number(usd)<0)continue;
    if(Number(usd)===0)zero++;
    n++;paise+=total;ai+=Number(usd)*settings.usdInr;
  }
  const gross=paise/100, fees=gross*settings.feePct;
  return {n,zero,excluded:revenue.size-n,gross,fees,ai,remaining:gross-fees-ai,feePct:settings.feePct,usdInr:settings.usdInr};
}
