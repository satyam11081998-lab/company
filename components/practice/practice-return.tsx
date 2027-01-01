import Link from 'next/link';
import type {ReactNode} from 'react';
import {createClient} from '@/lib/supabase/server';
import {progress, questionFor, taskFor, type CheckEvent} from '@/lib/practice/follow-up';

type Saved = {attempt_id:string; updated_at:string; practice_check_events:CheckEvent[]};

export default async function PracticeReturn({userId,history=false,children=null,timeZone}:{
  userId:string; history?:boolean; children?:ReactNode; timeZone?:string;
}) {
  const db=createClient();
  // The dashboard needs only a reference and check outcomes, never a CV,
  // edited map, written note or transcript.
  const {data,error}=await db.from('practice_reviews')
    .select('attempt_id,updated_at,practice_check_events(task,action,answer,created_at)')
    .eq('user_id',userId).order('updated_at',{ascending:false}).limit(8);
  if(error || !data?.length) return <>{children}</>;

  const {data:cases}=await db.from('attempt_history')
    .select('attempt_id,case_title,case_type').eq('user_id',userId)
    .in('attempt_id',data.map(row=>row.attempt_id));
  if (!cases?.length) return <>{children}</>;

  const rows=(data as Saved[]).flatMap(row=>{
    const attempt=cases.find(a=>a.attempt_id===row.attempt_id);
    if (!attempt) return [];
    const log=[...(row.practice_check_events || [])].sort((a,b)=>a.created_at.localeCompare(b.created_at));
    const task=log[0]?.task || taskFor(attempt.case_title,attempt.case_type);
    const q=questionFor(row.attempt_id,task);
    const state=progress(q,log);
    return [{id:row.attempt_id,title:attempt.case_title,label:state.label,skill:q.skill,complete:state.complete,
      date:new Date(row.updated_at).toLocaleDateString(timeZone ? 'en-US' : 'en-GB',
        {timeZone,day:'numeric',month:'short',year:'numeric'})}];
  });
  if(!rows.length) return <>{children}</>;
  const next=rows.find(row=>!row.complete);
  if(!history && !next) return <>{children}</>;
  return (
    <section className="mb-6 mt-4 rounded-xl border border-border bg-card p-5" aria-label="Private follow-ups">
      <h2 className="text-lg font-semibold tracking-tight">{history?'Your recent practice checks':'Try the same skill on a new problem'}</h2>
      <p className="mt-1 text-small text-muted-foreground">{history
        ? 'See your first answer and compare it with your saved work. These checks do not affect rank.'
        : 'Start on your own or open a hint. Your rank stays the same.'}</p>
      {(history ? rows.slice(0,4) : [next!]).map(row=>(
        <div key={row.id} className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <div className="min-w-0 flex-1 basis-60 break-words">
            <p className="text-body font-semibold">{row.skill} · {row.label}</p>
            <Link href={'/history/'+row.id+'#review'} className="text-small text-muted-foreground underline underline-offset-2">
              {row.title} · {row.date}
            </Link>
          </div>
          <Link href={'/history/'+row.id+'/check'} prefetch={false}
            className={history ? 'py-2 text-small font-semibold text-primary hover:underline' :
              'rounded-lg bg-primary px-4 py-3 text-small font-semibold text-primary-foreground hover:bg-primary-hover'}>
            {row.complete ? 'See my answer' : row.label==='Ready to try' ? 'Try the exercise' : 'Continue'}
          </Link>
        </div>
      ))}
    </section>
  );
}
