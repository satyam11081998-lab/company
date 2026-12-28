'use client';

import {useState} from 'react';
import type {journeyPreview} from '@/lib/crm/journeys';

export default function JourneyPreview({data:d}:{data:ReturnType<typeof journeyPreview>}){
  const [share,setShare]=useState(20);
  const control=(r:typeof d.rows[number])=>share===10?r.control10:r.control20;
  const eligible=d.rows.reduce((n,r)=>n+r.matched-r.held,0);
  const holdout=d.rows.reduce((n,r)=>n+control(r),0);
  return <div className="space-y-4">
    <section className="space-y-3 rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Who would receive a prompt?</h2>
        <span className="text-small font-semibold">Preview only</span>
      </div>
      <p className="text-small">No messages or assignments are created here. Matching uses the first applicable row below. The delivery service must still verify the current address, consent, blocklist and sending limits.</p>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <label className="flex flex-wrap items-center gap-2 text-small">Comparison group
          <select className="h-11 rounded-lg border border-border bg-background px-2" value={share} onChange={e=>setShare(Number(e.target.value))}>
            <option value={20}>20% target</option><option value={10}>10% target</option>
          </select>
        </label>
        <p className="text-small tabular-nums"><strong>{eligible-holdout}</strong> proposed prompts &middot; <strong>{holdout}</strong> comparison accounts</p>
      </div>
      {!eligible && <p className="rounded-lg bg-muted p-3 text-small font-medium">No audience currently passes the preview checks. Leave outreach paused.</p>}
      <div className="grid gap-3 text-small sm:grid-cols-2">
        <div>
          <h3 className="font-semibold">Support first</h3>
          <p>{d.open} open cases &middot; {d.unassigned} unassigned</p>
          <p>{d.held.support} matched learners held for an open case</p>
        </div>
        <div>
          <h3 className="font-semibold">Other exclusions</h3>
          <p>{d.held.optOut} opted out or restricted &middot; {d.held.consent} without confirmed permission &middot; {d.held.cooldown} contacted within 24 hours</p>
        </div>
      </div>
      <p className="text-small text-muted-foreground">{d.overlap} matched several rows &middot; {d.unmatched} outside these windows &middot; {d.unavailable} account checks unavailable</p>
    </section>
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="divide-y divide-border">{d.rows.map((r,i)=><article key={r.name} className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <div><h3 className="text-body font-semibold">{i+1}. {r.name}</h3>
          <p className="text-small text-muted-foreground">{r.trigger}</p></div>
        <div className="text-small"><p>{r.action}</p><p className="text-muted-foreground">Measure &middot; {r.measure}</p></div>
        <div className="grid grid-cols-2 gap-1 text-small tabular-nums sm:col-span-2 lg:col-span-1">
          <span>{r.matched} matched</span><span>{r.held} held</span>
          <strong>{r.matched-r.held-control(r)} prompts</strong><span>{control(r)} comparison</span>
        </div>
      </article>)}</div>
    </section>
    <p className="text-small text-muted-foreground">The same account stays in the same group at a given target. Small groups can differ from the target percentage. No lift is measured here. Before a pilot, agree on a minimum sample and compare completed outcomes over the same window. Pause on any consent error or support conflict.</p>
  </div>;
}
