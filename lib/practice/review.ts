import type { StructureNode } from '@/lib/interview-api';

export type Turn = { id: string; role: string; content: string | null; kind?: string };
type Exchange = { you_asked?: string; interviewer_said?: string; stronger_version?: string; why?: string };
type Branch = { id: string; parent: string; label: string; value: string; source?: string };
export type Frame = { nodes: Branch[]; message?: string; base: boolean };
export type Change = { value?: string; unit?: string; note?: string; op?: string; label?: string };
export type Draft = Record<string, Change>;

function normal(text: string) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}%]+/gu, ' ').trim();
}

// A model suggestion can be useful. Only a real user turn can be a quote.
export function linkExchanges(exchanges: Exchange[] = [], turns: Turn[]) {
  if (!Array.isArray(exchanges)) return [];
  const used = new Set<string>();
  return exchanges.flatMap(ex => {
    const quote = typeof ex?.you_asked === 'string' && normal(ex.you_asked);
    if (!quote || quote.length < 8) return [];
    const matches = turns.filter(t => t.role === 'user' && t.kind !== 'recommendation'
      && (' ' + normal(t.content || '') + ' ').includes(' ' + quote + ' '));
    if (matches.length !== 1 || used.has(matches[0].id)) return [];
    const turn = matches[0];
    used.add(turn.id);
    const i = turns.indexOf(turn);
    const reply = turns[i + 1]?.role === 'assistant' ? turns[i + 1].content : null;
    const margin = /\bmargins?\b/i.test(turn.content || '') && /\?|clarify|constraint|target/i.test(turn.content || '');
    const open = !reply || /\b(not (?:given|available|specified)|you (?:can|may) assume|no (?:target|data))\b/i.test(reply);
    const verify = margin && (open || !/margin|\d+\s*%/i.test(reply || ''));
    return [{
      turnId: turn.id, turn: i + 1, you_asked: turn.content || '',
      interviewer_said: reply || undefined,
      stronger_version: verify ? 'If there is no confirmed margin floor, may I state an assumption and test it?' : clip(ex.stronger_version, 1200),
      why: verify ? 'You already asked about margin. Check whether the reply settled it. A threshold makes the recommendation testable.' : clip(ex.why, 700),
    }];
  });
}

export function consistentFlags(flags: string[], fullArithmetic: boolean) {
  return (Array.isArray(flags) ? flags : []).filter(flag => typeof flag === 'string' && !(fullArithmetic &&
    /\b(arithmetic|maths?|calculations?|computation|numeracy)\b/i.test(flag)));
}

const validId = (x: unknown): x is string => typeof x === 'string' &&
  /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(x) && !Object.prototype.hasOwnProperty.call(Object.prototype, x);
const clip = (x: unknown, n: number) => typeof x === 'string' ? x.slice(0, n) : '';

export function framesOf(final: unknown, edits: unknown): Frame[] {
  const nodes = new Map<string, Branch>();
  const frames: Frame[] = [];
  function append(raw: unknown, source?: string, base = false) {
    if (!Array.isArray(raw)) return;
    const before = nodes.size;
    let changed = false;
    for (const item of raw.slice(0, 24)) {
      if (!validId(item?.id) || !clip(item.label, 64) || (!nodes.has(item.id) && nodes.size >= 24)) continue;
      const old = nodes.get(item.id);
      const next = { id: item.id, label: clip(item.label, 64), value: clip(item.value, 60),
        parent: validId(item.parent) ? item.parent : '', source };
      if (old && old.value === next.value && old.label === next.label && old.parent === next.parent) continue;
      nodes.set(item.id, next);
      changed = true;
    }
    if (changed || nodes.size > before) frames.push({nodes: Array.from(nodes.values()), message: source, base});
  }
  if (Array.isArray(edits)) for (const frame of edits.slice(-40)) {
    append(frame?.nodes, validId(frame?.message) ? frame.message : undefined, !!frame?.base);
  }
  append(final, undefined, true);
  return frames;
}

export function parseDraft(input: unknown, frame?: Frame): Draft {
  const out: Draft = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  for (const {id} of frame?.nodes || []) {
    const row = (input as Record<string, Change>)[id];
    if (!row || typeof row !== 'object') continue;
    const item: Change = {};
    for (const k of ['label','value','unit','note','op'] as const) {
      if (typeof row[k] === 'string') item[k] = clip(row[k], k === 'note' ? 320 : 60);
    }
    out[id] = item;
  }
  return out;
}

// Reject ambiguous strings, malformed grouping, dates, ranges and units in a number.
export function quantity(input: string): number | null {
  const m = input.trim().match(/^([+-]?(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d\d)+,\d{3}|\d+)(?:\.\d+)?)\s*(%|k|lakh|lakhs|m|million|cr|crore|crores)?$/i);
  if (!m) return null;
  const scale: Record<string, number> = {'%': .01, k: 1000, lakh: 1e5, lakhs: 1e5, m: 1e6, million: 1e6, cr: 1e7, crore: 1e7, crores: 1e7};
  const value = Number(m[1].replace(/,/g, '')) * (scale[m[2]?.toLowerCase()] || 1);
  return Number.isFinite(value) ? value : null;
}

const fmt = new Intl.NumberFormat('en-US', {maximumSignificantDigits: 10});
export function buildTree(frame: Frame, draft: Draft) {
  const visited = new Set<string>();
  const lookup = new Map<string, StructureNode>();
  const values = new Map<string, number | null>();
  function visit(b: Branch): StructureNode {
    visited.add(b.id);
    const edit = draft[b.id];
    const children: StructureNode[] = [];
    for (const child of frame.nodes) if (child.parent === b.id && !visited.has(child.id)) children.push(visit(child));
    const node: StructureNode = {id:b.id, label:edit?.label || b.label, value:edit?.value ?? b.value, children, kind:'stated'};
    const op = edit?.op;
    let value = quantity(node.value || '');
    if (op==='+' || op==='-' || op==='*' || op==='/') {
      if (children.length>=2) {
        node.role='derived';
        node.op=op;
        node.formula=children.map(c=>c.value || c.label).join(' '+({'*':'\u00d7','/':'\u00f7','+':'+','-':'\u2212'}[op])+' ');
      }
      const inputs = children.map(c => values.get(c.id) ?? null);
      const ok = inputs.length >= 2 && (inputs.length === 2 || ['+', '*'].includes(op)) &&
        inputs.every(v => v !== null) && !(op === '/' && inputs[1] === 0);
      const result = ok ? (inputs as number[]).reduce((a,b) =>
        op === '+' ? a+b : op === '-' ? a-b : op === '*' ? a*b : a/b) : NaN;
      value = Number.isFinite(result) ? result : null;
      node.value = value === null ? 'Check inputs' : fmt.format(value);
    }
    values.set(b.id, value);
    lookup.set(b.id, node);
    return node;
  }
  const children: StructureNode[] = [];
  for (const b of frame.nodes) if (!frame.nodes.some(n => n.id === b.parent) && !visited.has(b.id)) children.push(visit(b));
  for (const b of frame.nodes) if (!visited.has(b.id)) children.push(visit(b));
  const root: StructureNode = {id:'__root', label:'Your approach', children};
  return { root, lookup, values };
}

// Follow only relationships the learner has explicitly defined. A branch with
// no operation keeps its own stated value even if it also has child nodes.
export function scenarioInputs(result: StructureNode) {
  const inputs: StructureNode[] = [];
  function walk(node: StructureNode) {
    if(node.op) { node.children?.forEach(walk); return; }
    const amount=quantity(node.value || '');
    if(amount!==null && amount>0) inputs.push(node);
  }
  if(result.op) walk(result);
  return inputs;
}

// Preserve the displayed scale (30% -> 24%, 6.3 million -> 5.04 million).
// Re-run the same tree calculation using the exact text that could be saved.
export function scenario(frame:Frame, draft:Draft, output:string, input:string, percent:number) {
  if(!Number.isInteger(percent) || Math.abs(percent)>50) return null;
  const current=buildTree(frame,draft);
  const result=current.lookup.get(output);
  const start=current.values.get(output);
  if(!result || start==null) return null;
  const source=scenarioInputs(result).find(n=>n.id===input);
  if(!source?.value) return null;
  const raw=source.value.trim();
  const suffix=raw.match(/\s*[%a-z]+$/i)?.[0] || '';
  const n=Number(raw.slice(0,raw.length-suffix.length).replace(/,/g,''));
  const scaled=n*(100+percent)/100;
  if(!Number.isFinite(scaled) || scaled<=0 || scaled>Number.MAX_SAFE_INTEGER) return null;
  const value=percent===0 ? raw : new Intl.NumberFormat('en-US',{maximumSignificantDigits:14,useGrouping:false}).format(scaled)+suffix;
  if(value.length>60 || !quantity(value)) return null;
  const copy={...draft,[input]:{...draft[input],value}};
  const changed=buildTree(frame,copy);
  const end=changed.values.get(output);
  if(end==null)return null;
  const rate=start>0 ? 100*(end-start)/start : null;
  return {value,start,end,rate:rate!==null && Number.isFinite(rate)?rate:null,
    before:result.value,after:changed.lookup.get(output)?.value};
}

// Never convert a scored verdict into a practice grade through free-form prose.
export function learningText(text: string): string {
  if (typeof text !== 'string') return '';
  return text.split(/(?<=[.!?])\s+|\n+/).filter(s => {
    const score = /\b(?:scored?|rank(?:ed|ing)?|percentile|marks?)\b.{0,12}\d|\d+\s*(?:\/\s*100\b|out of\s+100\b|marks?\b|points?\b|(?:st|nd|rd|th)?\s*percentile\b)/i;
    // Catch rubric grades such as "Arithmetic (15/15)" while retaining worked calculations.
    const grade = /(?:^|[(:]|\b(?:earned|got|awarded|arithmetic|structure|quantitative|synthesis|judgment|creativity|presence|scoping|segmentation|sanity))\s*\d+(?:\.\d+)?\s*(?:\/|out of)\s*(?:5|10|15|20|25|30)\b(?!\s*[=+\-*])/i;
    return !score.test(s) && !grade.test(s);
  }).join(' ').trim();
}
