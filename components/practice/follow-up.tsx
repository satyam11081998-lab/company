'use client';

import {useState} from 'react';
import {Button} from '@/components/ui/button';
import {createClient} from '@/lib/supabase/client';
import {progress,parseAnswer,type CheckEvent,type Question} from '@/lib/practice/follow-up';

type Props = {
  id: string;
  question: Question;
  events: CheckEvent[];
  earlier: string;
  sourceId?: string;
  revised: string;
  revisionDate: string;
  canSave: boolean;
};

export default function FollowUp({id,question:q,events,earlier,sourceId,revised,revisionDate,canSave}:Props) {
  const [log,setLog] = useState(events);
  const [input,setInput] = useState('');
  const [selection,setSelection] = useState<number | null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [again,setAgain] = useState(false);
  const {first,hint,complete,label} = progress(q,log);
  const edited = first && Date.parse(revisionDate) > Date.parse(first.created_at);
  const chosen = q.choices ? selection : parseAnswer(input);

  async function record(action: CheckEvent['action'],answer:number | null) {
    if (busy || complete) return;
    setError('');
    setBusy(true);
    const row = {attempt_id:id,task:q.task,action,answer};
    try {
      if (!canSave) {
        setLog([...log,{...row,created_at:new Date().toISOString()}]);
      } else {
        const db=createClient();
        const result=await db.from('practice_check_events').insert(row);
        if (result.error && result.error.code !== '23505') throw new Error();
        // A second tab may already have recorded a hint or an earlier answer.
        const saved=await db.from('practice_check_events').select('task,action,answer,created_at')
          .eq('attempt_id',id).order('created_at');
        if (saved.error || !saved.data?.some(e => e.action === action && e.task === q.task)) throw new Error();
        setLog(saved.data as CheckEvent[]);
      }
      if(action!=='hint') {setInput('');setSelection(null);setAgain(false);}
    } catch {
      setError('Could not confirm the save. Your answer is still here. Try again or refresh to check History.');
    } finally {setBusy(false);}
  }

  function submit() {
    if (chosen === null) {setError(q.choices ? 'Choose an answer first.' : 'Enter a whole number between 0 and 1,000,000.');return;}
    if (first && chosen !== q.correct) {setAgain(true);setError('');return;}
    void record(first ? 'retry' : 'first',chosen);
  }

  return (
    <section className="mt-5 rounded-xl border border-border bg-card p-5 sm:p-7" aria-label="Skill check">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-small font-semibold text-muted-foreground">{q.skill}</p>
        <span className="rounded-lg bg-muted px-3 py-1 text-small font-semibold" role="status">{label}</span>
      </div>
      <h1 className="mt-4 text-2xl font-bold tracking-tight">{q.title}</h1>
      <p className="mt-3 text-base leading-relaxed">{q.problem}</p>
      {first && <div className="mt-4 rounded-lg bg-muted p-4 text-body">
        <p className="font-semibold">Your first answer</p>
        <p className="mt-1">{q.choices?.[first.answer!] ?? (String(first.answer) + ' ' + (q.unit || ''))}</p>
        {!complete && <p className="mt-2">{q.feedback?.[first.answer!] || 'Recheck the units and the constraint. You can try again.'}</p>}
      </div>}
      {hint && <p className="mt-4 text-body"><strong>Hint. </strong>{q.hint}</p>}

      {!complete ? (
        <form className="mt-5" onSubmit={e=>{e.preventDefault();submit();}}>
          <fieldset disabled={busy} className="min-w-0">
            {q.choices ? <><legend className="mb-2 text-small font-medium">Choose one</legend>
              {q.choices.map((choice,i)=><label className="mb-2 flex cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-3 text-body hover:bg-muted" key={choice}>
                <input type="radio" name="choice" className="mt-1 accent-primary" checked={selection === i} onChange={()=>{setSelection(i);setAgain(false);setError('');}}/>
                {choice}
              </label>)}</> : <label className="block text-small font-semibold">
                Your answer in {q.unit}
                <input inputMode="numeric" autoComplete="off" maxLength={16} className="mt-2 block h-12 w-full rounded-lg border border-border bg-background px-3 text-base font-medium tabular-nums focus-visible:ring-2 focus-visible:ring-primary"
                  value={input} onChange={e=>{setInput(e.target.value);setAgain(false);setError('');}}/>
              </label>}
            <p className="my-3 text-small text-muted-foreground">{canSave
              ? 'Your first answer, hint use and successful retry are saved privately. This does not use a case attempt or affect rank.'
              : 'Saving is unavailable. This check lasts until you leave the page.'}</p>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit">{busy ? 'Checking…' : first ? 'Try again' : 'Check my answer'}</Button>
              {!hint && <Button type="button" variant="outline" onClick={()=>record('hint',null)}>Show a hint</Button>}
            </div>
          </fieldset>
          {again && <p className="mt-3 text-small font-semibold" role="status">That still misses the target. {q.feedback?.[chosen!] || 'Work through one unit at a time.'}</p>}
          {error && <p className="mt-3 text-small text-destructive" role="alert">{error}</p>}
          {first && <details className="mt-4 text-body"><summary className="cursor-pointer font-semibold">See the worked answer</summary>
            <p className="mt-2">{q.solution}</p></details>}
        </form>
      ) : (
        <div className="mt-5 border-t border-border pt-5">
          <h2 className="text-lg font-semibold">Why it works</h2>
          <p className="mt-2 text-body">{q.solution}</p>
          <p className="mt-3 text-small text-muted-foreground">{{'capacity-v1':'Next time, check that demand and output cover the same time period before you divide.',
            'demand-v1':'Next time, separate the number of people from how often each person visits.',
            'margin-v1':'Next time, work backwards from the minimum profit you must keep on each sale.',
            'decision-v1':'Next time, name one outcome, one constraint and a fair comparison before you choose.'}[q.task]}</p>
        </div>
      )}
      {!canSave && complete && <p role="status" className="mt-3 text-small text-muted-foreground">This answer is temporary. Saving is unavailable.</p>}
      {first && (earlier || revised) && <div className="mt-6 border-t border-border pt-5">
        <h2 className="text-lg font-semibold">Compare your reasoning</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {earlier && <div className="min-w-0">
            <h3 className="text-small font-semibold text-muted-foreground">From your conversation</h3>
            <p className="mt-2 break-words text-body">{earlier}</p>
          </div>}
          {revised && <div className="min-w-0">
            <h3 className="text-small font-semibold text-muted-foreground">{edited?'Latest revision, edited after this check':'Your saved revision'}</h3>
            <p className="mt-2 break-words text-body">{revised}</p>
          </div>}
        </div>
        <a className="mt-4 inline-block text-small font-semibold text-primary hover:underline" href={'/history/'+id+(sourceId ? '#turn-'+sourceId : '#review')}>{sourceId ? 'See the original turn' : 'Return to your review'}</a>
      </div>}
    </section>
  );
}
