'use client';

import { useState, useMemo, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import type { StructureNode } from '@/lib/interview-api';
import StructureTree from '@/components/solve/structure-tree';
import { createClient } from '@/lib/supabase/client';
import { buildTree, quantity, scenario, scenarioInputs, type Draft, type Change, type Frame } from '@/lib/practice/review';
import { isCapacityQuestion } from '@/lib/practice/mode';
import type { ReviewData } from '@/lib/practice/review-data';
import SkillRetry from './skill-retry';

const input = 'mt-1 block w-full min-w-0 rounded-lg border border-border bg-background px-3 py-2 text-body text-foreground focus-visible:ring-2 focus-visible:ring-primary';
const ops: Record<string,string> = { '+': '+', '-': '−', '*': '×', '/': '÷' };
const action = 'min-h-10 py-2 text-small font-semibold text-primary hover:underline disabled:text-muted-foreground disabled:no-underline';
type Props = { review: ReviewData; title: string; sizing: boolean; history?: boolean };

export default function PracticeReview({review: r, title, sizing, history}: Props) {
  const last = r.frames.length - 1;
  const [index,setIndex] = useState(last);
  const [selected,setSelected] = useState('');
  const [draft,setDraft] = useState<Draft>(r.draft);
  const [undo,setUndo] = useState<Draft[]>([]);
  const [editing,setEditing] = useState(!!Object.keys(r.draft).length);
  const [revision,setRevision] = useState(r.revision);
  const [revisionTurn,setRevisionTurn] = useState(r.revisionTurn || '');
  const [version,setVersion] = useState(r.version);
  const [status,setStatus] = useState('');
  const [busy,setBusy] = useState(false);
  const frame = r.frames[index];
  const {root,lookup} = useMemo(() => buildTree(frame || {nodes:[],base:true}, editing ? draft : {}), [frame,editing,draft]);
  const previous = new Set((r.frames[index-1]?.nodes || []).map(n=>n.id));
  const changes = frame?.nodes.filter(n=>frame.message && n.source===frame.message)
    .map(n=>(previous.has(n.id)?'Updated ':'Added ')+n.label).join(' / ');
  const node = frame?.nodes.find(n => n.id === selected)
    || frame?.nodes.find(n => frame.message && n.source === frame.message)
    || frame?.nodes[0];
  const current = node && lookup.get(node.id);
  const original = quantity(node?.value || '');
  const revised = quantity(current?.value || '');
  const delta = original !== null && original > 0 && revised !== null && original !== revised
    ? (revised / original - 1) * 100 : null;
  const item = node ? draft[node.id] || {} : {};
  const turn = node?.source ? r.turns.find(t => t.role === 'user' && t.id === node.source) : null;
  const [turnId, setTurnId] = useState('');
  const student = r.turns.filter(t => t.role === 'user');
  const quote = turn || (!frame ? student.find(t => t.id === turnId) || student[student.length-1] : null);
  const capacity = sizing && isCapacityQuestion(title);
  const [saved, setSaved] = useState({draft:r.draft,revision:r.revision,revisionTurn:r.revisionTurn || ''});
  const dirty = JSON.stringify(saved) !== JSON.stringify({draft,revision,revisionTurn});
  const margin = !sizing && /\b(margins?|profits?|profitability|pricing|discounts?)\b/i.test(title + ' ' + (quote?.content || ''));
  const prompt = capacity ? 'Which unit or time period makes your capacity estimate defensible?'
    : sizing ? 'Which assumption changes your estimate most? Explain why.' : 'Which question would change your recommendation? Try asking it again.';
  function move(i:number) {
    setIndex(i);
    setSelected('');
    setEditing(false);
  }
  useEffect(() => {
    if (!history) return;
    function replay() {
      const step = r.frames.findIndex(f => f.message && '#map-' + f.message === window.location.hash);
      if (step < 0) return;
      setEditing(false);
      setSelected('');
      setIndex(step);
      document.getElementById('review')?.scrollIntoView({block:'start'});
    }
    replay();
    window.addEventListener('hashchange', replay);
    return () => window.removeEventListener('hashchange', replay);
  }, [history, r.frames]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function change(fields: Change, branch = node?.id) {
    if (!branch) return;
    setUndo(stack => [...stack.slice(-39),draft]);
    setDraft({...draft,[branch]:{...draft[branch],...fields}});
    setStatus('');
  }
  async function persist(remove = false) {
    if (busy) return;
    setBusy(true);
    setStatus('');
    try {
      const db = createClient();
      const data = {draft,revision,revision_turn_id:revisionTurn || null};
      // Match the last version so an old Results tab cannot overwrite a newer History edit.
      const query = version
        ? (remove ? db.from('practice_reviews').delete() : db.from('practice_reviews').update(data))
          .eq('attempt_id',r.attemptId).eq('user_id',r.userId).eq('updated_at', version)
        : db.from('practice_reviews').insert({...data,attempt_id:r.attemptId,user_id:r.userId});
      const result = await query.select('updated_at').single();
      if (result.error || !result.data) throw new Error();
      if (remove) {
        setDraft({}); setRevision(''); setUndo([]); setRevisionTurn(''); setSaved({draft:{},revision:'',revisionTurn:''});
        setVersion(undefined); setEditing(false); setStatus('Private copy deleted. Your submission is unchanged.');
      } else {
        setVersion(result.data.updated_at); setSaved({draft,revision,revisionTurn});
        setStatus('Saved privately. Reopen this conversation in History to continue.');
      }
    } catch {
      setStatus('Could not save this change. Your original is safe. Copy your edits before refreshing and check for a newer version in History.');
    } finally { setBusy(false); }
  }

  return (
    <section id={history ? 'review' : undefined} aria-label="Review your reasoning"
      className={history ? 'my-6 min-w-0 scroll-mt-24 rounded-xl border border-border bg-card p-4 text-foreground sm:p-6' : 'min-w-0 text-foreground'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold tracking-tight">{frame || !history ? 'Review your reasoning' : 'Try one step again'}</h2>
        {frame && <Button disabled={busy} type="button" variant="outline" onClick={() => {
          if (!editing) setIndex(last);
          setEditing(!editing);
        }}>{editing ? 'View original' : Object.keys(draft).length ? 'Return to edits' : 'Edit a copy'}</Button>}
      </div>
      <p className="mt-1 text-small text-muted-foreground">Your submitted answer stays unchanged. This practice uses no extra attempt.</p>
      {frame && <>
        <div className="my-3 flex flex-wrap items-center justify-between gap-2 border-y border-border py-1">
          <span className="text-small font-semibold" aria-live="polite">
            {editing ? 'Private working copy' : last === 0 && frame.base ? 'Final map only' :
              (frame.base ? 'Saved map' : 'Map change') + ' ' + (index+1) + ' of ' + (last+1)}
          </span>

        </div>
      </>}
      {!frame && student.length > 1 && <label className="mt-4 block text-small font-medium">Review a turn
        <select className={input} value={quote?.id} onChange={e => setTurnId(e.target.value)}>
          {student.map((t,i) => <option key={t.id} value={t.id}>{i+1}. {t.content?.slice(0,60)}</option>)}
        </select>
      </label>}
      <div className={frame ? 'mt-4 grid min-w-0 items-start gap-5 md:grid-cols-2' : 'mt-4'}>
        <div className="min-w-0 space-y-4">
          {frame && <>
            <StructureTree className="max-h-80" root={root}
              review={{draft:editing,playback:last>0 && !editing ? {
                index,total:last+1,move,change:frame.base?'Saved map':
                  (changes || 'Map updated')
              }:undefined}} selectedId={node.id} onSelect={n => setSelected(n.id)} />
            <label className="mt-3 block text-small font-medium">Choose a branch
              <select className={input} value={node.id} onChange={e => setSelected(e.target.value)}>
                {frame.nodes.map(n => <option key={n.id} value={n.id}>{lookup.get(n.id)?.label} {lookup.get(n.id)?.value}</option>)}
              </select>
            </label>
          </>}
          <div className="min-w-0 rounded-lg bg-muted p-4">
            <p className="text-small font-semibold">{quote ? 'Your words · Turn ' + (r.turns.indexOf(quote)+1) : 'Saved branch'}</p>
            <p className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap break-words text-body">
              {quote?.content || 'No source turn was recorded for this branch. Check the original conversation before relying on its value.'}
            </p>
            {quote && <a href={(history ? '' : '/history/' + r.attemptId) + '#turn-' + quote.id}
              className="mt-2 inline-block text-small font-semibold text-primary underline-offset-2 hover:underline">See in conversation</a>}
          </div>
        </div>
        {node && current && <div className="min-w-0 break-words rounded-lg border border-border p-4">
          <p className="text-small font-semibold">{node.label}</p>
          <div className="mt-3 grid grid-cols-2 gap-3 border-b border-border pb-3 tabular-nums">
            <div><p className="text-micro uppercase tracking-widest text-muted-foreground">Original</p>
              <p className="mt-1 text-xl font-semibold">{node.value || 'No figure'}</p>
            </div>
            {editing && <div aria-live="polite">
              <p className="text-micro uppercase tracking-widest text-muted-foreground">{item.op ? 'Calculated' : 'Your copy'}</p>
              <p className="mt-1 text-xl font-semibold">{current.value || 'No figure'}</p>
              {delta !== null && Number.isFinite(delta) && <p className="text-small text-muted-foreground">
                {Math.abs(delta).toLocaleString('en-US',{maximumFractionDigits:2})}% {delta > 0 ? 'higher' : 'lower'}
              </p>}
            </div>}
          </div>
          {!editing && <p className="mt-3 text-small text-muted-foreground">Select a branch to check its source. Edit a copy to add units or test a different assumption.</p>}
          {editing && <fieldset disabled={busy} className="mt-3 min-w-0 space-y-3 text-small">
            <label className="block">Branch name<input className={input} value={item.label ?? node.label} maxLength={60} onChange={e => change({label:e.target.value})}/></label>
            {(current.children?.length || 0) >= 2 && <label className="block">How do these branches combine?
              <select className={input} value={item.op || ''} onChange={e => change({op:e.target.value})}>
                <option value="">Keep my stated value</option>
                <option value="+">Add</option><option value="*">Multiply</option>
                {current.children?.length === 2 && <><option value="/">Divide first by second</option><option value="-">Subtract second from first</option></>}
              </select>
            </label>}
            {item.op ? <div className="rounded-lg bg-muted p-3" aria-live="polite">
              {current.children?.map(c => c.label + ' (' + (c.value || '?') + ')').join(' ' + ops[item.op] + ' ')}
              <strong className="block">= {current.value} {item.unit}</strong>
              <p className="mt-2 text-muted-foreground">{current.value === 'Check inputs' ? 'Enter a number for each child and check the denominator.' : 'Check the units and time periods. Only the arithmetic is automatic.'}</p>
            </div> : <label className="block">Revised assumption<input className={input} placeholder="Number or percentage" maxLength={60} value={item.value ?? node.value} onChange={e => change({value:e.target.value})}/></label>}
            <label className="block">Unit and period<input className={input} maxLength={60} placeholder="e.g. rides per vehicle per day" value={item.unit || ''} onChange={e => change({unit:e.target.value})}/></label>
            {current.op && <CompareInput key={JSON.stringify([node.id,draft])} frame={frame} draft={draft} output={current}
              apply={(id,value)=>change({value},id)}/>}
            <label className="block">How did you get it?<textarea className={input} rows={2} maxLength={320} value={item.note || ''} onChange={e => change({note:e.target.value})}/></label>
            <div className="flex flex-wrap gap-4">
              <button type="button" className={action} disabled={!undo.length} onClick={() => {
                setDraft(undo[undo.length-1]); setUndo(undo.slice(0,-1)); setStatus('');
              }}>Undo</button>
              <button type="button" className={action} onClick={() => {
                setUndo([...undo.slice(-39),draft]); setDraft({}); setStatus('');
              }}>Reset map</button>
            </div>
          </fieldset>}
        </div>}
      </div>
      <label className="mt-5 block text-body font-semibold">{prompt}
        <textarea className={input + ' font-normal'} rows={3} maxLength={1200} disabled={busy} value={revision}
          placeholder="Write a stronger explanation in your own words." onChange={e => {setRevision(e.target.value); if(!e.target.value.trim()) setRevisionTurn(''); setStatus('');}}/>
      </label>
      {revision.trim() && student.length > 0 && <label className="mt-3 block text-small font-medium">
        Compare with a turn from your conversation (optional)
        <select className={input + ' truncate font-normal'} disabled={busy} value={revisionTurn} onChange={e=>{setRevisionTurn(e.target.value);setStatus('');}}>
          <option value="">Keep this as a standalone note</option>
          {student.map(t=><option key={t.id} value={t.id}>Turn {r.turns.indexOf(t)+1} · {t.content?.slice(0,90)}</option>)}
        </select>
      </label>}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {r.canSave && <Button type="button" onClick={() => persist()} disabled={busy || !dirty}>{busy ? 'Working…' : 'Save private copy'}</Button>}
        {version && <button type="button" className={action} disabled={busy} onClick={() => {
          if (window.confirm('Delete this practice copy, notes and follow-up history? Your submitted attempt will remain.')) persist(true);
        }}>Delete copy</button>}
        <span role="status" className="text-small text-muted-foreground">{!r.canSave ? 'Saving is unavailable. Edits last until you leave this page.' : status || (dirty ? 'Unsaved changes' : version ? 'Saved in History' : '')}</span>
      </div>
      {version && !dirty && <a href={'/history/'+r.attemptId+'/check'}
        className="mt-4 inline-block py-1.5 text-body font-semibold text-primary hover:underline">Open your follow-up exercise</a>}
      <SkillRetry skill={capacity ? 'capacity' : sizing ? 'sizing' : margin ? 'margin' : 'decision'} />
    </section>
  );
}

function CompareInput({frame,draft,output,apply}:{
  frame:Frame;draft:Draft;output:StructureNode;
  apply:(id:string,value:string)=>void;
}){
  const options=scenarioInputs(output);
  const [id,setId]=useState(options[0]?.id || '');
  const [percent,setPercent]=useState(0);
  const selected=options.find(n=>n.id===id);
  if(!selected || output.value==='Check inputs') return null;
  const test=scenario(frame,draft,output.id,id,percent);
  const max=test?Math.max(test.start,test.end):0;
  const unit=draft[output.id]?.unit || '';
  return <section aria-label="Compare assumptions" className="min-w-0 space-y-2 border-y border-border py-3">
    <h3 className="text-body font-semibold">What if one input changes?</h3>
    <label className="block">Change one assumption
      <select className={input+' truncate'} value={id} onChange={e=>{setId(e.target.value);setPercent(0);}}>
        {options.map(n=><option key={n.id} value={n.id}>{n.label}</option>)}
      </select>
    </label>
    <div className="flex flex-wrap items-baseline justify-between gap-1 tabular-nums">
      <span>{selected.value} &rarr; <strong>{test?.value || 'Unavailable'}</strong> {draft[id]?.unit}</span>
      <span>{percent>0?'+':''}{percent}%</span>
    </div>
    <input type="range" aria-label="Relative change in assumption" className="h-9 w-full accent-foreground"
      min={-50} max={50} step={1} value={percent} onChange={e=>setPercent(Number(e.target.value))}/>
    <div className="flex justify-between text-micro text-muted-foreground">
      <span>50% lower</span><span>Current</span><span>50% higher</span>
    </div>
    {test ? <div className="space-y-2 rounded-lg bg-muted p-3 tabular-nums" aria-live="polite">
      <strong>{output.label}{unit?' ('+unit+')':''}</strong>
      {([['Current',test.before,test.start],['What if',test.after,test.end]] as const).map(([label,text,amount])=>
        <div key={label}>
          <div className="flex flex-wrap justify-between gap-x-2"><span>{label}</span><strong>{text}</strong></div>
          {max>0 && test.start>=0 && test.end>=0 && <div aria-hidden className="mt-1 h-2 rounded-full bg-card">
            <div className={'h-full rounded-full '+(label==='Current'?'bg-muted-foreground':'bg-foreground')} style={{width:(100*amount/max)+'%'}}/>
          </div>}
        </div>)}
      {test.rate!==null && percent!==0 && <p className="font-semibold">{test.end===test.start?'No change':
        (Math.abs(test.rate)<0.01?'Under 0.01':Math.abs(test.rate).toLocaleString('en-US',{maximumFractionDigits:2}))+'% '+(test.rate>0?'higher':'lower')}</p>}
    </div> : <p role="alert">Choose a smaller change or check your inputs.</p>}
    <p className="text-micro text-muted-foreground">Only this input varies. Check the units and whether the new value is realistic.</p>
    <div className="flex flex-wrap gap-x-4">
      <button type="button" className={action} disabled={!test || !percent} onClick={()=>test && apply(id,test.value)}>Apply to copy</button>
      <button type="button" className={action} disabled={!percent} onClick={()=>setPercent(0)}>Reset preview</button>
    </div>
  </section>;
}
