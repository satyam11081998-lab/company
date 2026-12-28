'use client';

import {useEffect, useRef, useState} from 'react';
import type {StructureNode} from '@/lib/interview-api';

type Box={node:StructureNode;x:number;depth:number;children:Box[]};
type Tile={x:number;y:number;label:string;value:string;links:number[]};

// Take a snapshot of only what can be drawn. No turns, notes, account data,
// identifiers, links to private routes or background requests.
function snapshot(nodes:Box[]):Tile[] {
  const indices=new Map(nodes.map((n,i)=>[n,i]));
  return nodes.map(n=>({
    x:n.x, y:n.depth, label:n.node.label, value:n.node.value || '',
    links:n.children.map(c=>indices.get(c)!),
  }));
}
function labelFor(text:string,values:boolean){
  const clean=text.replace(/\S+@\S+|(?:https?:\/\/|www\.)\S+|(?:\+?\d[\s().-]*){8,}/gi,'[hidden]');
  return values?clean:clean.replace(/\d[\d,.]*(?:\s?%)?/g,'...');
}

function draw(canvas:HTMLCanvasElement,tiles:Tile[],labels:boolean,values:boolean,draft:boolean){
  const w=208,h=values?126:90, pitch=h+54;
  const cards=tiles.map(t=>({...t,x:Math.round(t.x*1.25)+14,y:104+t.y*pitch}));
  const width=Math.max(540,...cards.map(t=>t.x+w+32));
  const height=Math.max(...cards.map(t=>t.y+h))+68;
  const offset=Math.max(0,(width-Math.max(...cards.map(t=>t.x+w+32)))/2);
  const ratio=Math.min(2,4096/width,4096/height,Math.sqrt(12000000/(width*height)));
  canvas.width=Math.floor(width*ratio);
  canvas.height=Math.floor(height*ratio);
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('Canvas unavailable');
  const css=getComputedStyle(canvas);
  const color=(key:string)=>'hsl('+css.getPropertyValue('--'+key).trim()+')';
  ctx.scale(ratio,ratio);
  ctx.fillStyle=color('background');ctx.fillRect(0,0,width,height);
  ctx.fillStyle=color('foreground');ctx.font='600 24px Inter, sans-serif';
  ctx.fillText('My reasoning map',32,44);
  ctx.font='500 15px Inter, sans-serif';ctx.fillStyle=color('muted-foreground');
  ctx.fillText(draft?'Practice copy':'Practice review',32,70);
  ctx.fillText('MECE.in',32,height-25);
  ctx.translate(offset,0);
  ctx.lineWidth=2;ctx.strokeStyle=color('muted-foreground');
  for(const card of cards)for(const index of card.links){
    const child=cards[index], y=card.y+h+27;
    ctx.beginPath();ctx.moveTo(card.x+w/2,card.y+h);ctx.lineTo(card.x+w/2,y);
    ctx.lineTo(child.x+w/2,y);ctx.lineTo(child.x+w/2,child.y);ctx.stroke();
  }
  const lines=(text:string,limit:number)=>{
    const rows:string[]=[];
    let part='';
    for(const letter of Array.from(text)){
      if(ctx.measureText(part+letter).width>w-24){
        const cut=part.lastIndexOf(' ');
        rows.push(cut>0?part.slice(0,cut):part);
        if(rows.length===limit){
          rows[limit-1]=rows[limit-1].slice(0,-2)+'\u2026';return rows;
        }
        part=cut>0?part.slice(cut+1):'';
      }
      part+=letter;
    }
    if(part)rows.push(part);
    return rows;
  }
  cards.forEach((card,i)=>{
    const x=card.x+12;
    ctx.beginPath();ctx.roundRect(card.x,card.y,w,h,10);
    ctx.fillStyle=color('card');ctx.fill();ctx.strokeStyle=color('border');ctx.stroke();
    ctx.fillStyle=color('foreground');ctx.font='600 16px Inter, sans-serif';
    const label=labels?labelFor(card.label,values):i?'Branch '+i:'My approach';
    lines(label,3).forEach((line,j)=>ctx.fillText(line,x,card.y+26+j*20,w-24));
    if(values && card.value){
      ctx.fillStyle=color('muted-foreground');ctx.font='500 15px Inter, sans-serif';
      lines(labelFor(card.value,true),2).forEach((line,j)=>ctx.fillText(line,x,card.y+91+j*19,w-24));
    }
  });
}

export default function MapPreview({nodes,draft,onDismiss}:{nodes:Box[];draft:boolean;onDismiss:()=>void}){
  const [tiles]=useState(()=>snapshot(nodes));
  const [fit,setFit]=useState(true);
  const [labels,setLabels]=useState(true);
  const [values,setValues]=useState(false);
  const [file,setFile]=useState<File|null>(null);
  const [message,setMessage]=useState('');
  const modal=useRef<HTMLDialogElement>(null);
  const image=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const el=modal.current!,old=document.body.style.overflow;
    el.showModal();
    document.body.style.overflow='hidden';
    return ()=>{el.close();document.body.style.overflow=old;};
  },[]);
  useEffect(()=>{
    let stale=false;
    const fail=()=>setMessage('Could not prepare this image. Close the preview and try again.');
    try{
      draw(image.current!,tiles,labels,values,draft);
      image.current!.toBlob(blob=>{
        if(stale)return;
        if(!blob)return fail();
        setFile(new File([blob],'MECE-reasoning-map.png',{type:'image/png'}));
      },'image/png');
    }catch{fail();}
    return ()=>{stale=true;};
  },[tiles,labels,values,draft]);
  function download(){
    if(!file)return;
    const url=URL.createObjectURL(file);
    const link=document.createElement('a');
    link.href=url;link.download=file.name;link.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),20000);
  }
  return <dialog ref={modal} aria-label="Preview map image" onCancel={e=>{e.preventDefault();onDismiss();}}
    className="m-auto max-h-[94dvh] w-[94vw] max-w-4xl overflow-y-auto rounded-xl border border-border bg-card p-4 text-foreground backdrop:bg-foreground/40 sm:p-6">
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-body font-semibold">Preview map image</h2>
      <button type="button" className="min-h-11 text-small font-semibold" onClick={onDismiss}>Close preview</button>
    </div>
    <p className="text-small text-muted-foreground">All branches from this step are included, even collapsed ones. Check labels for names and private details. Your conversation and notes stay out of the image.</p>
    <div className="flex flex-wrap gap-x-5 text-small">
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={labels} onChange={e=>{setFile(null);setMessage('');setLabels(e.target.checked);}}/>Use my labels</label>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={values} onChange={e=>{setFile(null);setMessage('');setValues(e.target.checked);}}/>Include figures</label>
      <button type="button" className="min-h-11 font-semibold hover:underline" onClick={()=>setFit(!fit)}>{fit?'Enlarge image':'Fit image'}</button>
    </div>
    <div className="max-h-[48dvh] overflow-auto rounded-lg border border-border bg-background">
      <canvas ref={image} aria-label="Map image preview" className="mx-auto block h-auto w-auto max-w-none" style={fit?{maxWidth:"100%",maxHeight:"48dvh"}:{width:Math.max(400,Math.max(...tiles.map(t=>t.x))*1.25+248)}}/>
    </div>
    {message && <p role="alert" className="pt-2 text-small">{message}</p>}
    <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
      <p className="mr-auto text-small text-muted-foreground">Created on this device. No public link.</p>
      {file && typeof navigator.share==='function' && navigator.canShare?.({files:[file]}) &&
        <button type="button" className="min-h-11 rounded-lg border border-border px-3 text-small font-semibold"
          onClick={async()=>{try{await navigator.share({files:[file]});}catch(e){if((e as Error).name!=='AbortError')setMessage('Sharing is unavailable. Save the PNG instead.');}}}>Share image</button>}
      <button type="button" className="min-h-11 rounded-lg bg-foreground px-3 text-small font-semibold text-background disabled:opacity-50" disabled={!file} onClick={download}>Save PNG</button>
    </div>
  </dialog>;
}
