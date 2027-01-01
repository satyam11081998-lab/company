'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, Pause, Pencil, Play } from 'lucide-react';
import type { SkillGraphData, SkillNodeData } from '@/lib/dashboard/skill-graph';
import type { NodeOpenTarget } from '@/lib/dashboard/node-to-case';
import type { ActivityItem } from '@/lib/dashboard/recent';
import { exercises, positions, type Prompt } from './skill-prompts';
import { CLUSTER_TO_CASEBOOK_SLUG } from '@/lib/dashboard/skill-briefs';

type BranchNode = Pick<SkillNodeData,'id'|'cluster'|'lbl'|'s'|'attempts'|'best'> & {
  average?: number | null; practiced?: number; lastAt?: string | null;
};
export interface CompassProps {
  graph: { nodes:BranchNode[]; edges:SkillGraphData['edges'] };
  branches?: {name:string; label:string; items:Prompt[]}[];
  preferred?: string;
  timeZone?:string;
  targets: Map<string, NodeOpenTarget>;
  feed: Pick<ActivityItem,'id'|'title'|'cluster'>[];
  hideLearn?: boolean;
}
const indiaStatus = {done:'Mastered', active:'Active', next:'Next', locked:'Locked'};
const phases = {done:0,active:1,next:2,locked:3};
const parent = [-1,0,1,2,2];
const centre = [330,235];
const placement = ([x,y]: number[]) => ({left:x/6.6+'%', top:y/4.7+'%'});
const dust = [[345,57],[127,27],[305,93],[333,130],[74,31],[101,289],[38,401],[302,386],[327,427],[547,421],[552,29],[603,63],[526,272],[323,332],[607,440],[363,395],[225,199],[189,290],[584,178],[480,279],[398,206],[107,411],[369,89],[136,108],[48,280],[266,299],[525,113],[252,128],[369,171],[90,168],[256,373],[550,397]];

// Prioritise live skills on the chart. Supplemental prompts remain selectable
// in the branch. Paths are a visual index, prerequisites come from real edges.
const indiaTopics = Object.entries(exercises).slice(0,10).map(([name,items]) => {
  const all = name === 'Finance' ? [...exercises['M&A'], ...items] : items;
  return { name, items:[...all.filter(q=>q.id),...all.filter(q=>!q.id)] };
});

function route(i: number, j: number) {
  let path = '';
  for (let k=j; k>=0; k=parent[k]) path = 'L'+positions[i][k+1].join(' ')+path;
  return 'M330 235'+path;
}

export default function SkillCompass({ graph, targets, feed, hideLearn, branches, preferred, timeZone }: CompassProps) {
  const status = branches ? {done:'Mastered',active:'In progress',next:'Next',locked:'Not started'} : indiaStatus;
  const topics = branches ?? indiaTopics;
  const nodes = new Map(graph.nodes.map(n=>[n.id,n]));
  const skill = (q: Prompt) => q.id ? nodes.get(q.id) : undefined;
  const first = (i: number) => Math.max(0,topics[i].items.findIndex(q=>skill(q)?.s === 'active'));
  const [focus,setFocus] = useState(() => {
    const i = preferred ? Math.max(0,topics.findIndex(t=>t.items[0].id===preferred)) : 0;
    return {i,j:first(i)};
  });
  const [paused,pause] = useState(false);
  const [tip,hover] = useState<{i:number;j:number}|null>(null);
  const map = useRef<HTMLDivElement>(null);
  const detail = useRef<HTMLElement>(null);
  const {i,j} = focus;
  const group = topics[i];
  const q = group.items[j];
  const node = skill(q);
  const root = branches ? skill(group.items[0]) : undefined;
  const tracked = root ?? node;
  const target = tracked && targets.get(tracked.id);
  const related = group.items.map(skill).filter((n): n is BranchNode=>!!n);
  const done = graph.nodes.filter(n=>n.s === 'done').length;
  const total = nodes.size;
  const selectedPath = j < 5 ? route(i,j) : null;
  const prevId = node && graph.edges.find(([from,to])=>to===node.id && nodes.get(from)?.s !== 'done')?.[0];
  const pre = prevId && nodes.get(prevId);
  const go = (a:number,b:number) => {
    setFocus({i:a,j:b}); hover(null);
    if (map.current && detail.current && detail.current.getBoundingClientRect().top >= map.current.getBoundingClientRect().bottom) {
      detail.current.scrollIntoView({block:'start'});
    }
  };
  const selectNode = (id:string) => {
    const branch = topics.findIndex(g=>g.items.some(item=>item.id===id));
    if (branch !== -1) go(branch,topics[branch].items.findIndex(item=>item.id===id));
  };
  function keys(event: React.KeyboardEvent<HTMLButtonElement>, a:number,b:number) {
    if(event.key==='Escape') {hover(null);return;}
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)) return;
    event.preventDefault();
    const row=(a+(event.key==='ArrowUp'?8:event.key==='ArrowDown'?2:0))%10;
    const col=event.key==='Home'?0:event.key==='End'?4:(b+(event.key==='ArrowLeft'?4:event.key==='ArrowRight'?1:0))%5;
    map.current?.querySelector<HTMLButtonElement>('[data-skill="'+row+'-'+col+'"]')?.focus();
  }
  const tipNode = tip && topics[tip.i].items[tip.j];
  const tipPosition = tip && positions[tip.i][tip.j+1];
  const recent = tracked ? feed.filter(item=>item.cluster===tracked.cluster).slice(0,3) : [];
  const brief = node && CLUSTER_TO_CASEBOOK_SLUG[node.cluster];
  const extra = graph.nodes.filter(n=>!topics.some(t=>t.items.some(p=>p.id===n.id)));

  return <section className={'mapchapter'+(paused?' motionPaused':'')} id="mapSection">
    {branches && <span id="skill-map" aria-hidden className="block scroll-mt-28" />}
    <div className="sectitle"><h2>Skill constellation</h2>
      <div className="legend">{Object.values(status).map(s=><span key={s}>{s}</span>)}<span>Practice</span></div>
      <button id="mapMotion" type="button" aria-label={paused?'Resume map motion':'Pause map motion'}
        onClick={()=>pause(!paused)}>{paused?<Play/>:<Pause/>}</button>
    </div>
    <div className="starspread">
      <div className="sky">
        <div id="skillmap" ref={map} role="group" aria-label="Choose a skill in the constellation" aria-describedby="mapHelp">
          <svg className="starChart" aria-hidden viewBox="0 0 660 470" preserveAspectRatio="none">
            <g className="stardust">{dust.map(([x,y],k)=>k%5?<circle key={k} cx={x} cy={y} r="1.45"/>:
              <path key={k} transform={'translate('+x+' '+y+')'} d="M0-5 Q.5-.6 4 0Q.5.6 0 5Q-.5.6 -4 0Q-.5-.6 0-5Z"/>)}</g>
            <g className="guides"><ellipse cx="330" cy="235" rx="171" ry="148"/><ellipse cx="330" cy="235" rx="253" ry="192"/></g>
            {topics.map(({items,name},a)=><g key={name} className={'starBranch'+(tip?.i===a?' readingPath':'')}>
              {items.slice(0,5).map((item,b)=>{
                const start = b ? positions[a][parent[b]+1] : centre;
                const n=skill(item);
                return <path key={b} className={'wire phase'+(n?phases[n.s]:2)}
                  d={'M'+start.join(' ')+'L'+positions[a][b+1].join(' ')}/>;
              })}
            </g>)}
            {selectedPath && <g id="selectionTrace" key={selectedPath}>
              <path className="trace" pathLength="100" d={selectedPath}/>
              <path className="traveller" pathLength="100" d={selectedPath}/>
            </g>}
          </svg>
          <div className="skillCompass">
            <svg viewBox="0 0 120 120" aria-hidden>
              <g className="ticks">{Array.from({length:60},(_,k)=><path key={k} d={k%5?'M60 1V4':'M60 1V7'} transform={'rotate('+k*6+' 60 60)'}/>)}</g>
              <circle cx="60" cy="60" r="49"/>
              {total>0&&<circle cx="60" cy="60" r="49" className="doneRing" pathLength="100"
                strokeDasharray={(100*done/total)+' 100'} transform="rotate(-90 60 60)"/>}
            </svg>
            <strong>{total ? <>{done}<small> / {total}</small></> : 'MECE'}</strong><span>{total?'Mastered':'Practice'}</span>
          </div>
          {topics.map(({name,items},a)=><div key={name} role="group" aria-label={name}>
            <button type="button" className="branchLabel" style={placement(positions[a][0])} data-branch={a}
              aria-pressed={i===a} onClick={()=>go(a,first(a))}>{name}</button>
            {items.slice(0,5).map((item,b)=>{
              const n=skill(item);
              const label=name+', '+(branches ? item.title : n?.lbl||item.title)+', '+(n?status[n.s]:'Practice');
              return <button key={item.title} className={'mapStar phase'+(n?phases[n.s]:4)}
                type="button" aria-label={label} aria-controls="skilldetail" data-skill={a+'-'+b}
                style={placement(positions[a][b+1])} tabIndex={(i===a?Math.min(j,4):first(a))===b?0:-1}
                onClick={()=>go(a,b)} onPointerEnter={()=>hover({i:a,j:b})} onPointerLeave={()=>hover(null)}
                onFocus={()=>hover({i:a,j:b})} onBlur={()=>hover(null)} onKeyDown={event=>keys(event,a,b)}
                aria-pressed={i===a && j===b}><i/></button>;
            })}
          </div>)}
          {tipPosition && tipNode && <div id="pointTip" aria-hidden style={{
            left:'clamp(0px, calc('+tipPosition[0]/6.6+'% - 100px), 100% - 200px)',
            bottom:(100-tipPosition[1]/4.7)+'%',marginBottom:16,width:200}}>
            {branches ? tipNode.title : skill(tipNode)?.lbl || tipNode.title} · {skill(tipNode)?status[skill(tipNode)!.s]:'Practice'}</div>}
        </div>
        <p className="fine" id="mapHelp">{branches
          ? 'To master a branch, average 80+ across at least two different scored questions. Practice here does not affect mastery.'
          : "Select a point to try a short question. Practice questions don't change mastery."}</p>
      </div>
      <section id="skilldetail" ref={detail} aria-label="Selected skill">
        <div className="branchInfo"><span className="kicker">{branches?.[i].label ?? group.name}</span>
          <span>{root ? status[root.s] : related.length ? related.filter(n=>n.s==='done').length+' of '+related.length+' mastered' : 'Practice'}</span></div>
        <div aria-live="polite"><h3 id="topicName">{branches ? q.title : node?.lbl || q.title}</h3>
          {root && <div className="fine">
            {root.average != null ? 'Average '+root.average+'/100 · ' : ''}
            {root.practiced ?? 0} practiced · {root.attempts} scored
            {root.lastAt && <> · Last practiced {new Date(root.lastAt).toLocaleDateString('en-US',{timeZone,month:'short',day:'numeric',year:'numeric'})}</>}
          </div>}
          {!root && node && <div className="fine">{status[node.s]}{node.best!=null?' · Best '+node.best+'/100':''}
            {node.attempts>0?' · '+node.attempts+(node.attempts===1?' attempt':' attempts'):''}</div>}
          <p>{q.idea}</p></div>
        <div className="miniPractice" key={q.title}>
          <div className="miniTitle"><Pencil/><b>{!branches && node?.s==='locked'?'Preview question':'Try it'}</b></div>
          <p>{q.question}</p>
          <details><summary><span className="seeWork">Show answer</span><span className="hideWork">Hide answer</span><ChevronDown/></summary>
            <p>{q.answer}</p></details>
        </div>
        {pre && node && ['locked','next'].includes(node.s) && topics.some(t=>t.items.some(item=>item.id===pre.id)) &&
          <div className="prereq">Practise first <button type="button" onClick={()=>selectNode(pre.id)}>{pre.lbl}</button></div>}
        <div className="skillLinks">
          {target && target.href!=='#' && (target.kind==='case'||!hideLearn) &&
            <Link className="textlink" href={target.href}>{target.resumeHint||'Start a case'}</Link>}
          {!target && <Link className="textlink" href="/practice">Browse practice</Link>}
          {!hideLearn && brief && target?.kind!=='learn' && <Link className="quiet" href={'/learn/casebook/'+brief}>Read the brief</Link>}
          <button type="button" id="backToMap" onClick={()=>{
            map.current?.querySelector<HTMLButtonElement>('.mapStar[tabindex="0"][data-skill^="'+i+'-"]')?.focus({preventScroll:true});
            map.current?.scrollIntoView({block:'center'});
          }}>Back to map</button>
        </div>
        {group.items.length>5 && <div className="supplement"><span>More in {group.name}</span>
          {group.items.slice(5).map((item,b)=><button key={item.title} type="button" onClick={()=>go(i,b+5)}>{item.title}</button>)}</div>}
        {!!recent.length && <div className="supplement"><span>Recent attempts</span>
          {recent.map(r=><Link href={'/results/'+r.id} key={r.id}>{r.title}</Link>)}</div>}
      </section>
    </div>
    {!!extra.length && <div className="supplement"><span>More skills</span>{extra.map(n=>
      <Link key={n.id} href={targets.get(n.id)?.href || '/practice'}>{n.lbl} · {status[n.s]}</Link>)}</div>}
  </section>;
}
