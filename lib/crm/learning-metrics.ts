import { BILLING_PERIOD_DAYS, isBillingPeriod } from '@/lib/billing';

const DAY = 86400000;
const ist = (time:number) => Math.floor((time+19800000)/DAY);
export type PracticeEvent = {user_id:string;created_at:string};
export type Receipt = {user_id:string;tier:string;currency:string;paid_at:string|null;created_at:string;
  amount_paise:number;razorpay_payment_id:string|null;status:string};
export type Invoice = {ref:string;currency:string;value:string;status:string};
export type Contact = {id:string;cost?:string|null;uid:string|null;cached:string|null;account:string|null;
  consent:string|null;optOut:string|null;basis:string|null;restricted:string|null};
export function learningMetrics(contacts:Contact[], events:PracticeEvent[], now:number) {
  const users = new Map<string,Contact>();
  const duplicates = new Set<string>();
  for (const c of contacts) {
    if (!c.uid) continue;
    if (users.has(c.uid)) duplicates.add(c.uid);
    users.set(c.uid,c);
  }
  for (const uid of duplicates) users.delete(uid);
  const history = new Map<string,number[]>();
  for (const event of events) {
    const time = Date.parse(event.created_at);
    if (!users.has(event.user_id) || !Number.isFinite(time) || time>now) continue;
    const h = history.get(event.user_id) || [];
    h.push(time);
    history.set(event.user_id,h);
  }
  let one=0, multiDay=0, eligible=0, returned=0, stale=0;
  for(const [uid,c] of users) {
    const h=(history.get(uid)||[]).sort((a,b)=>a-b);
    if (c.cached == null || Number(c.cached)!==h.length) stale++;
    if (!h.length) continue;
    if (h.length===1) one++;
    const next=h.find(t=>ist(t)>ist(h[0]));
    if (next!==undefined) multiDay++;
    if (now-h[0]>=7*DAY) {
      eligible++;
      if (next!==undefined && next-h[0]<=7*DAY) returned++;
    }
  }
  return {users,history,summary:{people:users.size,unmatched:contacts.length-users.size,stale,
    started:history.size,one,multiDay,eligible,returned}};
}

// Count a repeat only on the first paid plan's known term. Missing period
// information, a tier switch and a second purchase of a deck are distinct.
export function billingMetrics(payments:Receipt[], invoices:Invoice[], terms:Map<string,string>, people:Set<string>, now:number){
  const byUser=new Map<string,Receipt[]>(), refs=new Set<string>();
  const money=new Map<string,{currency:string;orders:number;paid:number;refunded:number;extras:number;extraPaid:number}>();
  let duplicates=0,mismatches=0,missingReference=0;
  const byRef=new Map<string,Invoice[]>();
  for (const row of invoices) if (row.ref) byRef.set(row.ref,[...(byRef.get(row.ref)||[]),row]);
  const time=(p:Receipt)=>Date.parse(p.paid_at||p.created_at);
  for(const p of [...payments].sort((a,b)=>time(a)-time(b))){
    if(!people.has(p.user_id) || !['paid','refunded'].includes(p.status) || time(p)>now)continue;
    const ref=p.razorpay_payment_id?.trim();
    if(!ref || !Number.isFinite(time(p)) || !Number.isSafeInteger(p.amount_paise) || p.amount_paise<=0){missingReference++;continue;}
    if(refs.has(ref)){duplicates++;continue;}
    refs.add(ref);
    const currency=p.currency || 'Unknown';
    const group=money.get(currency) || {currency,orders:0,paid:0,refunded:0,extras:0,extraPaid:0};
    money.set(currency,group);
    const invoice=byRef.get(ref) || [];
    if (invoice.length!==1 || invoice[0].currency!==currency || invoice[0].status?.toLowerCase()!==p.status ||
        Math.round(Number(invoice[0].value)*100)!==p.amount_paise) mismatches++;
    if(p.status==='refunded'){group.refunded+=p.amount_paise;continue;}
    if(p.tier==='addon'){group.extras++;group.extraPaid+=p.amount_paise;continue;}
    if(!['lite','pro'].includes(p.tier)){missingReference++;continue;}
    group.paid+=p.amount_paise; group.orders++;
    byUser.set(p.user_id,[...(byUser.get(p.user_id)||[]),p]);
  }
  let repeat=0,changed=0,unknown=0,eligible=0,renewed=0;
  for(const rows of byUser.values()){
    const first=rows[0], term=terms.get(first.razorpay_payment_id!);
    const days=isBillingPeriod(term) ? BILLING_PERIOD_DAYS[term] : null;
    if(rows.length>1)repeat++;
    if(rows.some(r=>r.tier!==first.tier))changed++;
    if(!days){unknown++;continue;}
    const end=time(first)+days*DAY;
    if(now<end+7*DAY)continue;
    eligible++;
    const next=rows[1];
    if(next && next.tier===first.tier && next.currency===first.currency && Math.abs(time(next)-end)<=7*DAY)renewed++;
  }
  return {money:[...money.values()],customers:byUser.size,repeat,changed,unknown,eligible,renewed,duplicates,mismatches,missingReference};
}
