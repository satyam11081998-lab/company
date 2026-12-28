import type { learningData } from '@/lib/crm/server/learning-data';

type Data = NonNullable<Awaited<ReturnType<typeof learningData>>>;
const when=(s:string)=>new Date(s).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
const fraction=(n:number,d:number)=>d ? (100*n/d).toFixed(1)+'%' : 'No eligible cohort';

export default function LearningMetrics({data}:{data:Data}) {
  const p=data.practice,b=data.billing,c=data.campus,k=data.costs;
  const inr=(v:number)=>v.toLocaleString('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2});
  const rows:[string,number,number][]=[
    ['First submission',p.started,p.people],['Practice on multiple days',p.multiDay,p.started],
    ['Returned within seven days',p.returned,p.eligible],
  ];
  return <div className="space-y-4">
    <section className="rounded-xl border border-border bg-card p-5">
      <p className="text-small text-muted-foreground">Through {when(data.at)} IST · Last successful CRM sync {data.synced ? when(data.synced)+' IST':'unavailable'}</p>
      <h2 className="mt-2 text-xl font-semibold">Do learners come back?</h2>
      <div className="my-5 space-y-4">{rows.map(([label,n,total])=><div key={label}>
        <div className="flex flex-wrap justify-between gap-2 text-small"><span>{label}</span><strong>{n} of {total} · {fraction(n,total)}</strong></div>
        <div className="mt-1.5 h-2 rounded-full bg-muted" aria-hidden><div className="h-2 rounded-full bg-primary" style={{width:(total?100*n/total:0)+'%'}} /></div>
      </div>)}</div>
      <p className="text-body">{p.people-p.started} have no submission. {p.one} submitted exactly once.</p>
      <p className="mt-2 text-small text-muted-foreground">Includes linked external contacts with a sign-up date. An eligible learner has had seven full days since their first submission. A return requires another submission on a later IST date within 168 hours. This measures activity. Skill improvement requires a separate assessment.</p>
      <p className="mt-2 text-small">Unmatched or duplicate contact rows {p.unmatched} · CRM submission counts that differ from source {p.stale}</p>
    </section>
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="text-lg font-semibold">Subscription purchases</h2>
      <p className="mt-2 text-body">{b.customers} plan buyers · {b.repeat} paid for a plan again · {b.changed} changed tiers</p>
      <p className="mt-2 text-small">Same-tier renewal proxy · {b.eligible ? b.renewed+' of '+b.eligible+' ('+fraction(b.renewed,b.eligible)+')':'No mature, documented terms'} · {b.unknown} first terms unknown</p>
      <p className="mt-1 text-small text-muted-foreground">Only documented monthly and quarterly first terms count, after seven days of grace. The next paid plan must match tier and currency within seven days either side of expiry. Add-ons are excluded. Small samples are directional.</p>
      {b.money.map(m=><div key={m.currency} className="mt-4 flex flex-wrap items-baseline justify-between gap-2 border-t border-border pt-3 text-small">
        <strong>{m.currency} {(m.paid/100).toFixed(2)} in plan payments</strong><span>{m.orders} receipts · {(m.refunded/100).toFixed(2)} marked refunded, excluded</span>
        <span className="w-full text-muted-foreground">{m.extras} add-on receipts totalling {m.currency} {(m.extraPaid/100).toFixed(2)}</span>
      </div>)}
      <p className="mt-3 text-small">Invoice discrepancies {b.mismatches} · Duplicate references {b.duplicates} · Incomplete receipts {b.missingReference}</p>
      <p className="mt-2 text-small text-muted-foreground">Each database payment reference counts once. Invoices are used only for comparison. Provider settlement and partial refunds need separate reconciliation.</p>
    </section>
    <section className="space-y-2 rounded-xl border border-border bg-card p-5">
      <h2 className="text-lg font-semibold">What remains after two costs?</h2>
      {k.n>0 ? <div className="grid gap-3 text-small tabular-nums sm:grid-cols-2 lg:grid-cols-4">
        {([['Receipts',k.gross],['Estimated fees',k.fees],['Recorded AI cost',k.ai],['Remaining',k.remaining]] as const)
          .map(([label,amount])=><div key={label}><p>{label}</p><strong className="text-body">{inr(amount)}</strong></div>)}
      </div>:<p>No comparable INR purchases are available.</p>}
      <p className="text-small">{k.n} INR-only buyers including add-ons. {k.excluded} excluded for refunds, missing information, duplicate references or other currencies. {k.zero} have zero recorded AI cost.</p>
      <p className="text-small text-muted-foreground">Modelled using {(100*k.feePct).toFixed(2)}% fees and {inr(k.usdInr)} per USD of AI usage, editable under Assumptions. Costs may be incomplete. Taxes, acquisition, support and overhead are excluded. This figure cannot establish profitability.</p>
    </section>
    <section className="space-y-3 rounded-xl border border-border bg-card p-5">
      <h2 className="text-lg font-semibold">Campus activity and partnerships</h2>
      {c ? <>
        <p className="text-body">{c.withActivity} of {c.campuses} colleges had practice activity over the last 30 days.</p>
        <p className="text-small">{c.linked} linked students &middot; {c.active} submitted &middot; {c.returning} practised on more than one IST date.</p>
        <p className="text-small">{c.explore} campuses have at least three returning students and no recorded campus deal. Review fit before considering a pilot. {c.unassigned} college accounts lack an owner.</p>
        <div className="border-t border-border pt-3 text-small">
          <p className="font-semibold">Partnership pipeline</p>
          <p>{c.open} open, including {c.pilots} in demo or pilot &middot; {c.won} won &middot; {c.lost} lost</p>
          <p>{c.followUp} open deals need an owner, a linked campus or an updated closing date.</p>
        </div>
      </>:<p role="alert">Campus records could not be verified. Refresh to retry.</p>}
    </section>
  </div>;
}
