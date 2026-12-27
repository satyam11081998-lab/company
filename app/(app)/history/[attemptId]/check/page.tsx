import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import FollowUp from '@/components/practice/follow-up';
import {createClient} from '@/lib/supabase/server';
import {loadReview} from '@/lib/practice/review-data';
import {questionFor,taskFor,type CheckEvent} from '@/lib/practice/follow-up';

export const dynamic = 'force-dynamic';

export default async function CheckPage({params}:{params:{attemptId:string}}) {
  const id=params.attemptId;
  const db=createClient();
  const {data:{user}}=await db.auth.getUser();
  if(!user) redirect('/login?next=/history/'+encodeURIComponent(id)+'/check');
  const [review,attempt,log]=await Promise.all([
    loadReview(id,user.id),
    db.from('attempt_history').select('case_title, case_type')
      .eq('user_id',user.id).eq('attempt_id',id).maybeSingle(),
    db.from('practice_check_events').select('task,action,answer,created_at')
      .eq('attempt_id',id).order('created_at'),
  ]);
  if(!attempt.data || !review) notFound();
  if(!review.version) redirect('/history/'+id+'#review');

  const events=(log.data || []) as CheckEvent[];
  const task=events[0]?.task || taskFor(attempt.data.case_title,attempt.data.case_type);
  const nodes=review.frames[review.frames.length-1]?.nodes || [];
  const branch=nodes.find(n=>review.draft[n.id]?.note?.trim()) ||
    nodes.find(n=>review.draft[n.id]?.value && review.draft[n.id]?.value!==n.value);
  const note=review.revision.trim();
  const sourceId=note ? review.revisionTurn : branch?.source;
  const source=review.turns.find(t=>t.role==='user' && t.id===sourceId);
  const edit=branch && review.draft[branch.id];
  const revised=note || edit?.note || (edit?.value ? [edit.label || branch?.label, edit.value, edit.unit].filter(Boolean).join(' ') : '');

  return (
    <main className="container max-w-3xl py-8">
      <Link href={'/history/'+id+'#review'} className="text-small font-semibold text-primary hover:underline">Back to your review</Link>
      <p className="mt-5 text-small text-muted-foreground">A different problem after {attempt.data.case_title}</p>
      <FollowUp key={id} id={id} question={questionFor(id,task)} events={events}
        earlier={source?.content || ''} sourceId={source?.id} revised={revised} revisionDate={review.version} canSave={!log.error}/>
      <div className="mt-6 flex flex-wrap gap-5 text-small font-semibold">
        <a href="/history" className="hover:underline">Your history</a>
        <Link href="/practice" className="hover:underline">Choose another challenge</Link>
      </div>
    </main>
  );
}
