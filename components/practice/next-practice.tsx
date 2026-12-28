'use client';

import { useState } from 'react';
import Link from 'next/link';
import { suggestPractice } from '@/app/(app)/practice/suggest';
import { pickExercise, type Format, type Suggestion } from '@/lib/practice/next-practice';

type Exercise={id:string;type:string;title:string};
export default function NextPractice({cases,estimates,sizing,tab}:{
  cases:Exercise[];estimates:Exercise[];sizing:string;tab:string;
}) {
  const [result,setResult]=useState<{format:Format;data:Suggestion}|null>(null);
  const [loading,setLoading]=useState<Format|null>(null);
  const [failed,setFailed]=useState(false);
  async function request(format:Format){
    setLoading(format);setFailed(false);setResult(null);
    try {setResult({format,data:await suggestPractice(format)});}
    catch {setFailed(true);}
    finally {setLoading(null);}
  }
  const focus=result?.data.focus;
  const next=focus && pickExercise(result?.format==='estimate'?estimates:cases,focus.skill);
  return <section id="next-practice" aria-label="Practice suggestion" className="rounded-xl border border-border bg-card px-4 py-3 sm:px-5">
    <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
      <div>
        <h2 className="text-body font-semibold text-foreground">What should I work on next?</h2>
        <p className="text-small text-muted-foreground">Use up to five recent scored reviews for a one-time suggestion.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {([['case','Cases'],['estimate',sizing]] as const).filter(([key])=>tab==='scored'?key==='case':tab==='guesstimates'?key==='estimate':true)
          .map(([key,label])=><button key={key} type="button" disabled={!!loading} onClick={()=>request(key)}
          className="min-h-11 rounded-lg border border-border px-3 text-small font-semibold text-primary hover:bg-muted disabled:opacity-60">
          {loading===key?'Checking reviews...':label}</button>)}
      </div>
    </div>
    <div aria-live="polite">
      {failed && <p className="pt-3 text-small">We could not load your reviews. Choose a format to retry or keep browsing below.</p>}
      {result && <div className="mt-3 space-y-2 border-t border-border pt-3 text-small">
        {focus ? <>
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h3 className="text-body font-semibold">{focus.title}</h3>
            <Link href={'/results/'+focus.id} className="font-medium text-primary underline underline-offset-4">See the review</Link>
          </div>
          <p className="text-muted-foreground">This was the largest relative gap in {focus.count} of {result.data.reviewed} complete {result.data.reviewed===1?'review':'reviews'} for this format.</p>
          <p className="text-body">{focus.exercise}</p>
          <p><strong>Check yourself.</strong> {focus.check}</p>
          {next?<Link className="block break-words py-2 font-semibold text-primary hover:underline" href={'/cases/'+next.id}>Try {next.title} &rarr;</Link>
            :<p>There are no new matches. Broaden your filters or retry a question from Attempted.</p>}
        </>:<p>{result.data.reviewed?'No clear gap stands out. Try a different topic below.':'Complete a scored attempt in this format to get a suggestion.'}</p>}
        <button className="min-h-11 font-medium text-muted-foreground hover:underline" type="button" onClick={()=>setResult(null)}>Clear suggestion</button>
      </div>}
    </div>
  </section>;
}
