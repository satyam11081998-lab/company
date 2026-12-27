'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { progress, questionFor, taskFor, type CheckEvent, type TaskKey } from '@/lib/practice/follow-up';

// Only these authored prompts can enter the composer. No private values,
// previous messages, saved notes or identifiers go into an AI request.
const prompts: Record<TaskKey, [string, string, string]> = {
  'capacity-v1': [
    'Can you help me match the time units for demand and capacity? Ask me one question and let me do the maths.',
    'Let me work out how much one unit can handle first. Can you check my units once I explain?',
    'Once I estimate capacity, challenge one assumption about peak demand or downtime. Let me test its effect.',
  ],
  'demand-v1': [
    'Can you ask me what I am counting and over what period, before I calculate?',
    'Let me separate the size of the group from how often something happens. Please check for double counting.',
    'After I give my estimate, challenge my most sensitive assumption and let me recalculate.',
  ],
  'margin-v1': [
    'Can you help me identify the financial constraint with one question before I calculate?',
    'Let me work backwards from the minimum acceptable result. Please check the logic after I try.',
    'Once I make a recommendation, ask me when a change in cost would reverse it.',
  ],
  'decision-v1': [
    'Can you ask me to name the decision and the constraint before I choose an approach?',
    'Let me propose a fair comparison. Please ask about one factor that might change the result.',
    'Once I make a recommendation, ask what evidence would change my mind.',
  ],
};

type Entry = CheckEvent & { attempt_id: string };
export function focusFor(rows: Entry[], task: TaskKey) {
  const latest = rows.find(e => e.task === task && e.action === 'first');
  if (!latest) return null;
  const id = latest.attempt_id;
  const q = questionFor(id, task);
  const log = rows.filter(e => e.attempt_id === id).reverse();
  const state = progress(q, log);
  const level = !state.complete ? 0 : state.first?.answer !== q.correct || state.helped ? 1 : 2;
  return { id, label:state.label, title:q.title, prompt:prompts[task][level] };
}

export default function CoachFocus({title, kind, userId, onDraft}: {
  title:string; kind:string; userId:string; onDraft:(draft:string)=>void;
}) {
  const [focus,setFocus] = useState<ReturnType<typeof focusFor>>(null);
  const [status,setStatus] = useState('');
  const [busy,setBusy] = useState(false);
  const [added,setAdded] = useState(false);

  async function suggest() {
    const task = taskFor(title, kind);
    setBusy(true);
    try {
      // Recent outcomes only, on request. RLS checks the current session again.
      const db = createClient();
      const latest = await db.from('practice_check_events')
        .select('attempt_id,practice_reviews!inner(user_id)')
        .eq('practice_reviews.user_id',userId).eq('task',task).eq('action','first')
        .order('created_at',{ascending:false}).limit(1).maybeSingle();
      if (latest.error) throw latest.error;
      if (!latest.data) {
        setStatus('No recent answer for this skill yet. Finish a check from a saved review to get a suggestion here.');
        return;
      }
      const {data,error} = await db.from('practice_check_events')
        .select('attempt_id,task,action,answer,created_at')
        .eq('attempt_id',latest.data.attempt_id).eq('task',task)
        .order('created_at',{ascending:false});
      if(error) throw error;
      const next = focusFor(data || [],task);
      if(next) setFocus(next);
      else setStatus('This check is no longer available.');
    } catch {
      setStatus('Could not load your last check. You can still use the starting hint.');
    } finally { setBusy(false); }
  }

  return <div className="text-small leading-relaxed">
    {!focus && !status && <button type="button" onClick={suggest} disabled={busy}
      className="py-2 text-left font-semibold text-primary hover:underline">
      {busy ? 'Looking for a related check…' : 'Suggest a coaching prompt from my last check'}
    </button>}
    {status && <p className="py-2 text-muted-foreground" role="status">{status}</p>}
    {focus && <div className="mt-2 rounded-lg bg-muted p-3">
      <a href={'/history/'+focus.id+'/check'} target="_blank" rel="noopener noreferrer"
        className="font-semibold underline underline-offset-2">{focus.title} · {focus.label}</a>
      <p className="my-2">{focus.prompt}</p>
      <p className="text-muted-foreground">Only the prompt goes into your draft. You can edit it before sending.</p>
      <button type="button" disabled={added} onClick={()=>{onDraft(focus.prompt);setAdded(true);}}
        className="mt-1 py-2 font-semibold text-primary hover:underline disabled:text-muted-foreground">
        {added ? 'Added to draft' : 'Add to my draft'}
      </button>
    </div>}
  </div>;
}
