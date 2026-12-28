'use client';

import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Plus, Share2 } from 'lucide-react';
import MapPreview from '@/components/solve/map-preview';
import type { CSSProperties } from 'react';
import type { StructureNode } from '@/lib/interview-api';

/**
 * The reasoning map, shared by practice, worked examples and saved reviews.
 *
 * The candidate's own decomposition, drawn as they talk. Not a decoration: it is the shared
 * artefact the interviewer can point at ("you have price under cost — is that where it sits?"),
 * and it is what turns prose reasoning into something a reader can check at a glance.
 *
 * DESIGN CONTRACT (docs/CASEBOOK_DESIGN_CONTRACT.md) — this component is held to it:
 *   §C  semantic tokens only. No raw hex, no rgb(). Every colour below is a CSS variable.
 *   §C  cardinal red (--primary) is RESERVED. Here it marks exactly one thing: the node under
 *       discussion right now. Nothing else is red, or the reservation means nothing.
 *   §C  no multi-colour scales. Confidence is carried by monochrome weight — stroke width and
 *       a muted fill — never by a green/amber/red ramp.
 *   §D  no left-accent borders anywhere.
 *   §C  equal-width columns: siblings are laid out on a uniform pitch, never proportional.
 *   §B  the declared type classes only (.text-small, .text-micro). No ad-hoc font sizes.
 *   §B  headings and labels at full strength. No opacity on text.
 *   §H  reads as the `diagram` block of the casebook family: an SVG map, quiet, typographic.
 *
 * Deliberately NOT here: animation on every re-render (it redraws on each turn and a moving
 * tree is unreadable), icons inside nodes, drop shadows, gradients, rounded "AI" pills.
 */

/**
 * The node shape comes from the WIRE, so it is declared once, in lib/interview-api.ts,
 * beside the call that receives it — the backend builds it (services/structure_tree.py),
 * that module types it, this one only draws it.
 *
 * It was briefly declared in both places, on the reasoning that TypeScript is structural
 * so two identical shapes interchange. They were not identical: the wire sends `null` for
 * a node carrying no figure, and `string | null` is not assignable to `string | undefined`.
 * A duplicated type does not stay in sync by good intentions — the second copy is the bug.
 *
 * Re-exported so importing it from this component keeps working.
 */
export type { StructureNode } from '@/lib/interview-api';

export interface StructureTreeProps {
  root: StructureNode | null;
  /** The node the conversation is on right now. The only thing drawn in --primary. */
  activeId?: string | null;
  /** The node the candidate has tapped, if any. Shares the active treatment: at most one
   *  of the two is ever set, because tapping a node is choosing what to talk about next. */
  selectedId?: string | null;
  /** Without an action handler, a tap only inspects the branch inside this view. */
  onSelect?: (node: StructureNode) => void;
  className?: string;
  review?: {draft:boolean; playback?:Playback};
}

/* Geometry. A fixed pitch keeps siblings on equal columns (§C) and keeps the diagram legible
   whatever the depth — proportional spacing collapses the moment one branch grows. */
const NODE_W = 168;
const NODE_H = 68;
const GAP_X = 20;
const GAP_Y = 52;
const PAD = 14;

interface Laid {
  node: StructureNode;
  x: number;
  y: number;
  depth: number;
  children: Laid[];
}

/** Tidy bottom-up layout: a parent centres over its children, leaves pack left to right. */
function layout(node: StructureNode, depth: number, cursor: { x: number }, folded:Set<string>): Laid {
  const kids = folded.has(node.id) ? [] : (node.children ?? []).map((c) => layout(c, depth + 1, cursor, folded));
  let x: number;
  if (kids.length === 0) {
    x = cursor.x;
    cursor.x += NODE_W + GAP_X;
  } else {
    x = (kids[0].x + kids[kids.length - 1].x) / 2;
  }
  return { node, x, y: PAD + depth * (NODE_H + GAP_Y), depth, children: kids };
}

function flatten(l: Laid, out: Laid[] = []): Laid[] {
  out.push(l);
  l.children.forEach((c) => flatten(c, out));
  return out;
}

function NodeBox({ l, activeId, selectedId, onSelect, isNew }: {
  l: Laid;
  activeId?: string | null;
  selectedId?: string | null;
  onSelect?: (node: StructureNode) => void;
  /** Appeared on this turn. Animates in once so the candidate sees it arrive. */
  isNew?: boolean;
}) {
  const { node, x, y } = l;
  const active = node.id === activeId;
  const selected = node.id === selectedId;
  const clickable = Boolean(onSelect) && node.id !== '__root';
  const gap = node.kind === 'gap';
  const inferred = node.kind === 'inferred';
  // The branch that actually explained the case, on a worked answer. §C reserves colour, so
  // this is carried by stroke weight and a bolder label — which also means it composes with
  // the active treatment instead of fighting it: colour says "where you are", weight says
  // "this is the branch that mattered", and a node can honestly be both.
  const driver = node.kind === 'driver';
  // A node computed from its children, rather than a figure they supplied. Its formula is
  // drawn beneath it, between the node and the branches it combines.
  const derived = node.role === 'derived';

  // §C monochrome only. A gap is a thinner, dashed outline of the same hue — never a
  // different colour, because a second colour would read as a second meaning.
  const stroke = active || selected ? 'hsl(var(--primary))' : 'hsl(var(--border))';
  const fill = active || selected
    ? 'hsl(var(--primary) / 0.06)'
    : gap
      ? 'transparent'
      : 'hsl(var(--card))';

  // The whole node is the control, not a tiny icon inside it: on a phone the target has
  // to be the box. role/tabIndex rather than a <button> because a button cannot wrap an
  // SVG <rect> — so Enter and Space are handled by hand, which a real button would give
  // for free and which is exactly the kind of thing that silently goes missing.
  const press = clickable ? () => onSelect!(node) : undefined;

  return (
    <g
      data-new={isNew ? '' : undefined}
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      aria-pressed={clickable ? selected : undefined}
      aria-label={clickable
        ? `${node.label}${node.value ? `, ${node.value}` : ''}${gap ? ', not covered yet' : ''}`
        : undefined}
      onClick={press}
      onKeyDown={clickable ? (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press!(); }
      } : undefined}
      className={clickable ? 'cursor-pointer focus:outline-none [&>rect]:focus-visible:stroke-2' : undefined}
    >
      <title>{[node.label,node.value,node.share,node.formula].filter(Boolean).join(' / ')}</title>
      <rect
        x={x}
        y={y}
        width={NODE_W}
        height={NODE_H}
        rx={8}                       /* §14 radius scale: 12 / 8 / 16 */
        fill={fill}
        stroke={stroke}
        strokeWidth={driver ? 2 : active || selected ? 1.5 : 1}
        strokeDasharray={gap ? '4 3' : undefined}
      />
      <foreignObject x={x} y={y} width={NODE_W} height={NODE_H}>
        <div className="flex h-full flex-col justify-center px-3">
          <span
            className={
              'text-small leading-tight ' +
              (active || driver
                ? 'font-semibold text-foreground'
                : gap
                  ? 'text-muted-foreground'
                  : 'text-foreground')
            }
            style={{
              display: '-webkit-box',
              WebkitLineClamp: 2,
              overflowWrap: 'anywhere',
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            } as CSSProperties}
          >
            {node.label}
          </span>
          {(node.value || node.share) && (
            /* Figures are the one thing a reader scans for. Tabular numerals so columns of
               them line up down the tree.

               A segmentation node carries both: "~900 Mn (65%)". The share goes SECOND and
               stays muted — the absolute is the quantity the arithmetic above uses, the
               share is how it was arrived at. Leading with the percentage reads as though
               the percentage were the value, which is the error this split exists to avoid. */
            <span className="truncate text-micro tabular-nums text-muted-foreground">
              {node.value}
              {node.share && (
                <span className={node.value ? 'ml-1' : ''}>
                  {node.value ? `(${node.share})` : node.share}
                </span>
              )}
            </span>
          )}
          {!node.value && !node.share && node.implied && (
            /* What their own numbers come to. The arrow marks it as arithmetic the tool
               did, not a figure they gave -- the distinction has to survive a glance,
               because one is their claim and the other is a consequence of it. */
            <span className="truncate text-micro tabular-nums text-muted-foreground">
              <span aria-hidden>⇒ </span>
              <span className="sr-only">implied: </span>
              {node.implied}
            </span>
          )}
          {!node.value && !node.share && !node.implied && gap && (
            /* The gap says what is missing, never what it should be. */
            <span className="text-micro text-muted-foreground">not yet</span>
          )}
        </div>
      </foreignObject>
      {!l.children.length && !!node.children?.length && <text x={x+NODE_W/2} y={y+NODE_H+17} className="text-micro" fill="hsl(var(--muted-foreground))" textAnchor="middle">+ {node.children.length} below</text>}
      {l.children.length>0 && derived && node.formula && (
        /* The equation that produces this node, under it, between it and its children --
           so the arrow down the tree reads as "this is how the branches below combine".
           §B micro class, muted: it is a caption on the structure, not a heading in it. */
        <foreignObject x={x - 16} y={y + NODE_H + 2} width={NODE_W + 32} height={18}>
          <div className="flex h-full items-center justify-center">
            <span className="text-micro text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis px-1">
              {node.formula}
            </span>
          </div>
        </foreignObject>
      )}
      {inferred && (
        /* "You implied this" — a hairline under the box, not a badge. */
        <line
          x1={x + 10}
          y1={y + NODE_H + 3}
          x2={x + NODE_W - 10}
          y2={y + NODE_H + 3}
          stroke="hsl(var(--muted-foreground) / 0.5)"
          strokeWidth={1}
          strokeDasharray="3 3"
        />
      )}
    </g>
  );
}

function Edges({ l, path }: { l: Laid; path: Set<string> }) {
  return (
    <>
      {l.children.map((c) => {
        const x1 = l.x + NODE_W / 2;
        const y1 = l.y + NODE_H;
        const x2 = c.x + NODE_W / 2;
        const y2 = c.y;
        const mid = y1 + GAP_Y / 2;
        return (
          <g key={c.node.id}>
            {/* Orthogonal elbows, not curves: a consulting tree is drawn square. The edge
                INTO a driver node is weighted with it, so the branch that explained the case
                reads as a path down the tree rather than as a run of unrelated bold boxes. */}
            <path
              d={`M ${x1} ${y1} V ${mid} H ${x2} V ${y2}`}
              fill="none"
              stroke={path.has(c.node.id) ? 'hsl(var(--foreground) / 0.62)' : 'hsl(var(--muted-foreground) / 0.42)'}
              strokeWidth={path.has(c.node.id) || c.node.kind === 'driver' ? 1.75 : 1}
              strokeDasharray={c.node.kind === 'gap' ? '4 3' : undefined}
            />
            <Edges l={c} path={path} />
          </g>
        );
      })}
    </>
  );
}

function StructureTreeImpl({root,activeId,selectedId,onSelect,className='',review}:StructureTreeProps) {
  const [collapsed,setCollapsed]=useState<Set<string>>(new Set());
  const [full,setFull]=useState(false);
  const [preview,setPreview]=useState(false);
  const [chosen,setChosen]=useState<string|null>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const whole=useMemo(()=>root ? flatten(layout(root,0,{x:PAD},new Set())) : [],[root]);
  const laid=useMemo(()=>root ? layout(root,0,{x:PAD},collapsed) : null,[root,collapsed]);
  const nodes=useMemo(()=>laid ? flatten(laid) : [],[laid]);
  const focus=selectedId || activeId || chosen;
  const visible=nodes.some(n=>n.node.id===focus);
  const seen=useRef<Set<string>|null>(null);
  const fresh=useMemo(()=>{
    const prev=seen.current;
    return new Set(whole.filter(n=>prev && !prev.has(n.node.id)).map(n=>n.node.id));
  },[whole]);
  useEffect(()=>{seen.current=new Set(whole.map(n=>n.node.id));},[whole]);
  // Choosing a hidden branch (including from the review selector) opens its path.
  useEffect(()=>{
    if(!focus)return;
    const parents=new Map<string,string>();
    whole.forEach(n=>n.children.forEach(c=>parents.set(c.node.id,n.node.id)));
    setCollapsed(prev=>{
      const next=new Set(prev);
      let id=focus;
      for(let i=0;i<whole.length && parents.has(id);i++){
        id=parents.get(id)!;
        next.delete(id);
      }
      return next.size===prev.size?prev:next;
    });
  },[focus,whole]);
  useEffect(()=>{
    if(!full)return;
    const el=dialog.current!;
    const old=document.body.style.overflow;
    el.showModal();
    document.body.style.overflow='hidden';
    return ()=>{document.body.style.overflow=old;el.close();};
  },[full]);
  if(!laid)return <EmptyState className={className}/>;
  const width=Math.max(...nodes.map(n=>n.x))+NODE_W+PAD;
  const height=Math.max(...nodes.map(n=>n.y))+NODE_H+PAD+22;
  const folded=whole.some(n=>collapsed.has(n.node.id) && n.children.length);
  function toggle(id:string){
    const next=new Set(collapsed);
    if (next.has(id)) next.delete(id); else next.add(id);
    setCollapsed(next);
  }
  function compact(){
    const next=new Set<string>();
    if(!folded)whole.forEach(n=>{if(n.depth===1 && n.children.length) next.add(n.node.id);});
    setCollapsed(next);
  }
  const path=new Set<string>();
  if (focus && visible) {
    path.add(focus);
    for(let i=nodes.length-1;i>=0;i--){
      if(nodes[i].children.some(c=>path.has(c.node.id))) path.add(nodes[i].node.id);
    }
  }
  const pick=onSelect || ((n:StructureNode)=>setChosen(n.id));
  const panel=(expanded:boolean)=><MapPanel nodes={nodes} all={whole} active={visible?focus:null} width={width} height={height}
    full={expanded} expand={()=>setFull(!expanded)} className={className} toggle={toggle} folded={folded} compact={compact}
    onSelect={pick} playback={review?.playback} share={review?()=>setPreview(true):undefined}>
    <Edges l={laid} path={path}/>
    {nodes.map(n=><NodeBox key={n.node.id} l={n} activeId={visible?focus:null} isNew={fresh.has(n.node.id)}
      selectedId={selectedId} onSelect={pick}/>)}
  </MapPanel>;
  return <div className="min-w-0">
    <style>{`
      @keyframes mece-node-in { from { opacity: 0; transform: translateY(7px) } to { opacity: 1; transform: none } }
      .mece-tree g[data-new] { animation: mece-node-in 340ms cubic-bezier(.2,.7,.3,1) both }
      @media (prefers-reduced-motion: reduce) { .mece-tree g[data-new] { animation: none } }
    `}</style>
    {panel(false)}
    <dialog ref={dialog} aria-label="Full screen reasoning map" onCancel={e=>{e.preventDefault();setFull(false);}}
      className="m-0 h-[100dvh] max-h-none w-screen max-w-none overflow-auto bg-card p-0 text-foreground">
      {full && panel(true)}
    </dialog>
    {preview && review && <MapPreview nodes={whole} draft={review.draft} onDismiss={()=>setPreview(false)}/>}
  </div>;
}

type Zoom = number | 'fit';
type Playback = {index:number; total:number; move:(i:number)=>void; change:string};

function MapPanel({nodes, all, width, height, active, expand, full, toggle, compact, folded,
  onSelect, className, playback, share, children}:{
  nodes:Laid[]; all:Laid[]; width:number; height:number; active:string|null;
  expand:()=>void; full:boolean; toggle:(id:string)=>void; compact:()=>void;
  folded:boolean; onSelect?:(n:StructureNode)=>void; className?:string;
  playback?:Playback; share?:()=>void; children:React.ReactNode;
}) {
  const box=useRef<HTMLDivElement>(null);
  const [zoom,setZoom]=useState<Zoom>(1);
  const [size,setSize]=useState({w:0,h:0});
  const drag=useRef<{x:number;y:number;left:number;top:number}|null>(null);
  const anchor=useRef<{x:number;y:number}|null>(null);
  const target=nodes.find(n=>n.node.id===active) || nodes[0];
  const modeFit=zoom==='fit';
  const scale=modeFit ? (size.w && size.h ? Math.min(1,(size.w-4)/width,(size.h-4)/height) : 1) : zoom;
  const parents=new Map<string,Laid>();
  nodes.forEach(n=>n.children.forEach(c=>parents.set(c.node.id,n)));
  const trail:Laid[]=[target];
  while(parents.has(trail[0].node.id) && trail.length<nodes.length) trail.unshift(parents.get(trail[0].node.id)!);
  const current=target.node;
  const hidden=all.length-nodes.length;
  const open=all.filter(l=>l.node.kind==='gap').length;
  const count=all.filter(l=>l.node.id!=='__root').length;
  const position=useRef<SVGRectElement>(null);
  function track() {
    const el=box.current, rect=position.current;
    if(!el || !rect) return;
    rect.setAttribute('x',String(el.scrollLeft/scale));
    rect.setAttribute('y',String(el.scrollTop/scale));
    rect.setAttribute('width',String(Math.min(width,el.clientWidth/scale)));
    rect.setAttribute('height',String(Math.min(height,el.clientHeight/scale)));
  }
  useEffect(()=>{
    const el=box.current!;
    const update=()=>setSize({w:el.clientWidth,h:el.clientHeight});
    update();
    const observer=new ResizeObserver(update);
    observer.observe(el);
    return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    const el=box.current!;
    const point=anchor.current || {x:target.x+NODE_W/2,y:target.y+NODE_H/2};
    el.scrollLeft=point.x*scale-el.clientWidth/2;
    el.scrollTop=point.y*scale-el.clientHeight/2;
    anchor.current=null;
    track();
  },[scale,target.node.id,target.x,target.y,size.w,size.h,width,height,zoom]);
  function step(factor:number){
    const el=box.current!;
    const next=Math.max(0.2,Math.min(3,scale*factor));
    if(next===scale)return;
    if(!modeFit && (el.scrollWidth>el.clientWidth || el.scrollHeight>el.clientHeight)) anchor.current={
      x:el.scrollWidth>el.clientWidth?(el.scrollLeft+el.clientWidth/2)/scale:target.x+NODE_W/2,
      y:el.scrollHeight>el.clientHeight?(el.scrollTop+el.clientHeight/2)/scale:target.y+NODE_H/2
    };
    setZoom(next);
  }
  const btn='inline-flex min-h-11 min-w-10 shrink-0 items-center justify-center rounded-lg px-2 text-small font-semibold hover:bg-muted focus-visible:ring-2 focus-visible:ring-foreground disabled:text-muted-foreground';
  const overview=full && (width*scale>size.w*1.5 || height*scale>size.h*1.5);
  const thumb=Math.min((size.w<500?88:154)/width,36/height);
  return <div className={full?'flex h-full min-h-0 flex-col gap-2 p-3 sm:p-5':'min-w-0'}>
    {full && <div className="flex flex-wrap items-center justify-between gap-x-3">
      <h2 className="text-body font-semibold">Reasoning map</h2>
      <button type="button" className={btn} onClick={expand}>Close full screen</button>
    </div>}
    <div className="flex flex-wrap items-center justify-between gap-x-2 border-b border-border pb-1">
      <div className="flex items-center">
        <button type="button" className={btn} aria-label="Zoom out" disabled={scale<=0.2} onClick={()=>step(0.8)}><Minus size={16}/></button>
        <button type="button" className={btn+' tabular-nums'} aria-label="Reset zoom to 100%" title="Reset zoom" onClick={()=>setZoom(1)}>{Math.max(1,Math.round(100*scale))}%</button>
        <button type="button" className={btn} aria-label="Zoom in" disabled={scale>=3} onClick={()=>step(1.25)}><Plus size={16}/></button>
        <button type="button" className={btn} title="Fit visible branches" aria-pressed={modeFit} onClick={()=>setZoom('fit')}>Fit</button>
      </div>
      <div className="flex flex-wrap items-center">
        {all.some(n=>n.depth>1) && <button type="button" className={btn} onClick={compact}>{folded?'Expand all':'Collapse all'}</button>}
        {!full && <button type="button" className={btn} aria-label="Open full screen" title="Full screen" onClick={expand}><Maximize2 size={17}/></button>}
        {share && <button type="button" className={btn+' gap-1'} onClick={share}><Share2 size={15}/>Share map</button>}
      </div>
    </div>
    {playback && <div className="flex flex-wrap items-center gap-x-2 text-small">
      <button type="button" className={btn} disabled={!playback.index} onClick={()=>playback.move(playback.index-1)}>Previous</button>
      <input className="h-10 min-w-12 flex-1 accent-foreground" type="range" aria-label="Replay map changes" min={1} max={playback.total} value={playback.index+1}
        onChange={e=>playback.move(Number(e.target.value)-1)}/>
      <button type="button" className={btn} disabled={playback.index+1===playback.total} onClick={()=>playback.move(playback.index+1)}>Next</button>
      <span className="w-full min-w-0 truncate pb-1 text-micro text-muted-foreground" aria-live="polite">{playback.index+1} / {playback.total} &middot; {playback.change}</span>
    </div>}
    <div className={full?'relative min-h-24 flex-1':'relative'}>
      <div ref={box} onScroll={track} role="region" aria-label="Reasoning map canvas" tabIndex={0}
        className={'overflow-auto overscroll-contain bg-background select-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-foreground '+(full?'h-full':(className||''))}
        style={{height:full?'100%':Math.min(360,Math.max(142,height+16)),cursor:'grab'}}
        onPointerDown={e=>{
          if(e.pointerType!=='mouse' || e.button!==0 || (e.target as Element).closest('[role="button"]'))return;
          const el=e.currentTarget;
          drag.current={x:e.clientX,y:e.clientY,left:el.scrollLeft,top:el.scrollTop};
          el.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e=>{
          const d=drag.current;
          if(!d)return;
          e.currentTarget.scrollLeft=d.left+d.x-e.clientX;
          e.currentTarget.scrollTop=d.top+d.y-e.clientY;
        }}
        onLostPointerCapture={()=>{drag.current=null}}>
        <div className="grid min-h-full min-w-full place-items-center" style={{width:width*scale,height:height*scale}}>
          <svg className="mece-tree block max-w-none" viewBox={'0 0 '+width+' '+height} role={onSelect?'group':'img'}
            aria-label="Your structure so far" width={width*scale} height={height*scale}
            style={{width:width*scale,height:height*scale,maxWidth:'none'}}>
            {children}
          </svg>
        </div>
      </div>
    </div>
    <div className={'border-t border-border pt-2 text-small '+(full?'max-h-[26dvh] overflow-auto':'')}>
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <p className="text-micro text-muted-foreground tabular-nums">{count-open} mapped{open>0?' / '+open+' open':''}{hidden>0?' / '+hidden+' hidden':''}</p>
        {overview && <button type="button" aria-label="Map overview. Click to jump or press Enter to centre the selected branch."
        className="flex min-h-11 items-center rounded-lg border border-border bg-card p-1"
        onClick={e=>{
          const el=box.current!, b=e.currentTarget.querySelector('svg')!.getBoundingClientRect();
          const x=e.detail?(e.clientX-b.left)/b.width*width:target.x+NODE_W/2;
          const y=e.detail?(e.clientY-b.top)/b.height*height:target.y+NODE_H/2;
          el.scrollTo(x*scale-el.clientWidth/2,y*scale-el.clientHeight/2);
        }}>
        <svg viewBox={'0 0 '+width+' '+height} width={width*thumb} height={height*thumb} aria-hidden>
          {nodes.map(n=><rect key={n.node.id} x={n.x} y={n.y} width={NODE_W} height={NODE_H} fill={target===n?'hsl(var(--primary))':'hsl(var(--muted-foreground))'}/>)}
          <rect ref={position} fill="hsl(var(--foreground) / 0.07)" stroke="hsl(var(--foreground))" vectorEffect="non-scaling-stroke"/>
        </svg>
      </button>}
        {target.depth>0 && !!current.children?.length && <button type="button" onClick={()=>toggle(current.id)} className={btn}>
          {target.children.length?'Collapse branch':'Expand branch'}</button>}
      </div>
      {active && current.id!=='__root' && <div className="break-words pb-1">
        <div className="flex flex-wrap items-baseline gap-x-1">
          {trail.filter(n=>n.node.id!=='__root').map(n=>n===target?
            <strong className="min-w-0" key={current.id}>{current.label}</strong>:
            <button type="button" key={n.node.id} className="min-h-9 min-w-0 text-left text-muted-foreground hover:underline" onClick={()=>onSelect?.(n.node)}>{n.node.label} &rsaquo;</button>)}
        </div>
        {(current.formula || current.value || current.implied || current.share) && <p className="tabular-nums">
          {current.formula}{current.formula && (current.value || current.implied)?' = ':''}
          {current.value || (current.implied?'Implied '+current.implied:'')}{current.share?' ('+current.share+')':''}
        </p>}
      </div>}
    </div>
  </div>;
}

/**
 * What the panel shows before the candidate has said anything.
 *
 * WHY THIS IS NOT ONE GREY SENTENCE ANY MORE
 *
 * It used to be: "Your structure appears here as you talk through it." A first-time visitor
 * read that, understood nothing, and had no reason to believe anything worth seeing was
 * coming. The most distinctive thing this product does was represented, at the exact moment
 * a new user decides whether to bother, by a line of muted text.
 *
 * So the empty state DEMONSTRATES instead of describing. A three-box skeleton draws itself
 * on a loop: root, then two branches, then a dashed one. That last beat is the whole pitch
 * -- it shows the diagram naming a branch the candidate has NOT opened, which is the thing
 * no chat transcript can do for them. By the time they type, they already know what the
 * dashes mean, so the legend has less work to do and the first real node lands as a payoff
 * rather than a surprise.
 *
 * It is a loop and not a one-shot because the panel is often off-screen on first paint; a
 * single play would be missed by most of the people it exists for.
 */
function EmptyState({ className = '' }: { className?: string }) {
  return (
    <div className={`flex h-full flex-col justify-center gap-4 px-1 py-6 ${className}`}>
      <style>{`
        @keyframes mece-draw { to { stroke-dashoffset: 0; } }
        @keyframes mece-pop  { 0%,100% { opacity: 0 } 8%,92% { opacity: 1 } }
        .mece-seed [data-draw] {
          stroke-dasharray: 220; stroke-dashoffset: 220;
          animation: mece-draw 5.2s ease-in-out infinite;
        }
        .mece-seed [data-pop] { opacity: 0; animation: mece-pop 5.2s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .mece-seed [data-draw] { stroke-dashoffset: 0; animation: none }
          .mece-seed [data-pop]  { opacity: 1; animation: none }
        }
      `}</style>

      <svg className="mece-seed w-full" viewBox="0 0 300 150" fill="none" role="img"
           aria-label="A diagram of your structure will be drawn here as you talk">
        {/* root */}
        <rect data-pop style={{ animationDelay: '0s' }} x="86" y="8" width="128" height="34"
              rx="6" fill="hsl(var(--card))" stroke="hsl(var(--border))" strokeWidth="1.5"/>
        <rect data-pop style={{ animationDelay: '0s' }} x="96" y="19" width="78" height="5" rx="2.5"
              fill="hsl(var(--muted-foreground) / 0.35)"/>
        {/* connectors */}
        <path data-draw style={{ animationDelay: '.35s' }} d="M150 42 V62 H40 V82" fill="none"
              stroke="hsl(var(--border))" strokeWidth="1.5"/>
        <path data-draw style={{ animationDelay: '.55s' }} d="M150 42 V62 H150 V82" fill="none"
              stroke="hsl(var(--border))" strokeWidth="1.5"/>
        <path data-draw style={{ animationDelay: '1.5s' }} d="M150 42 V62 H260 V82" fill="none"
              stroke="hsl(var(--border))" strokeWidth="1.5" strokeDasharray="4 3"/>
        {/* two branches they said */}
        <rect data-pop style={{ animationDelay: '.5s' }} x="2" y="82" width="76" height="32"
              rx="6" fill="hsl(var(--card))" stroke="hsl(var(--border))" strokeWidth="1.5"/>
        <rect data-pop style={{ animationDelay: '.5s' }} x="11" y="92" width="44" height="4.5" rx="2.25"
              fill="hsl(var(--muted-foreground) / 0.35)"/>
        <rect data-pop style={{ animationDelay: '.9s' }} x="112" y="82" width="76" height="32"
              rx="6" fill="hsl(var(--card))" stroke="hsl(var(--border))" strokeWidth="1.5"/>
        <rect data-pop style={{ animationDelay: '.9s' }} x="121" y="92" width="52" height="4.5" rx="2.25"
              fill="hsl(var(--muted-foreground) / 0.35)"/>
        {/* the branch they have NOT opened — the point of the whole panel */}
        <rect data-pop style={{ animationDelay: '1.7s' }} x="222" y="82" width="76" height="32"
              rx="6" fill="none" stroke="hsl(var(--border))" strokeWidth="1.5" strokeDasharray="4 3"/>
        <rect data-pop style={{ animationDelay: '1.7s' }} x="231" y="92" width="38" height="4.5" rx="2.25"
              fill="hsl(var(--muted-foreground) / 0.22)"/>
      </svg>

      <div className="space-y-1.5 px-2">
        <p className="text-small font-medium text-foreground">Your thinking, drawn as you talk.</p>
        <p className="text-micro text-muted-foreground">
          Say how you&rsquo;d break the problem down. Each split becomes a box — and the
          branches you haven&rsquo;t opened yet appear dashed, so you can see what is missing
          before the interviewer does.
        </p>
      </div>
    </div>
  );
}

/* The tree redraws on every turn of a live conversation. Memoised so a parent re-render from
   an unrelated piece of state does not re-run the layout. */
export const StructureTree = memo(StructureTreeImpl);
export default StructureTree;

/**
 * What the shapes mean. Without this the dashed boxes read as a rendering fault rather
 * than as "the framework expects this and you have not opened it yet" — the diagram's
 * whole vocabulary is three visual states, and two of them are not self-evident.
 *
 * Deliberately one line of plain words, not a boxed key with swatches: a legend that
 * takes up more room than the thing it explains is a sign the thing needs redrawing.
 */
export const StructureLegend = memo(function StructureLegend(
  { className = '' }: { className?: string },
) {
  return (
    <p className={`text-micro text-muted-foreground ${className}`}>
      <span className="text-foreground">Solid</span> is what you have said ·{' '}
      <span className="text-foreground">dashed</span> is a branch the framework expects ·{' '}
      <span className="text-foreground">⇒</span> is what your numbers come to ·{' '}
      <span className="text-primary">red</span> is where you are.
      {' '}Tap any box to take it further.
    </p>
  );
});

/**
 * The diagram as plain indented text.
 *
 * The thing students actually pass around is a screenshot or a paste into a group chat,
 * and an SVG does neither. An outline survives WhatsApp, a notes app and an email, costs
 * nothing to produce, and needs no image service.
 */
export function outlineOf(node: StructureNode | null, depth = 0): string {
  if (!node) return '';
  const pad = '  '.repeat(depth);
  const value = node.value ? ` — ${node.value}` : node.kind === 'gap' ? ' — (not yet)' : '';
  const head = `${pad}${depth ? '• ' : ''}${node.label}${value}`;
  const formula = node.formula ? `\n${pad}  = ${node.formula}` : '';
  const kids = (node.children ?? []).map((c) => outlineOf(c, depth + 1)).join('\n');
  return head + formula + (kids ? '\n' + kids : '');
}
