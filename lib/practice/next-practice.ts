import { SCORE_DIMENSION_MAX, GUESSTIMATE_DIMENSIONS, GUESSTIMATE_DIMENSION_MAX,
  GUESSTIMATE_DIMENSION_MAX_LEGACY } from '@/lib/constants';

const drills: Record<string,[string,string,string]> = {
  structure: ['Structure','Sketch two or three branches before you ask for numbers.','Can each driver sit in exactly one branch?'],
  quantitative: ['Working with numbers','Write the equation first. Give every input a unit and a time period.','Would doubling one input change the result in the direction you expect?'],
  synthesis: ['Closing the case','Give your decision, one supporting fact and a risk in three sentences.','Can the client tell what to do on Monday?'],
  business_judgment: ['Business judgment','Name the constraint most likely to change your decision.','What would make the alternative worth choosing?'],
  creativity: ['Alternative approaches','Offer a second way to reach the objective without changing price.','Does it work through a different driver?'],
  presence: ['Clear communication','State your hypothesis in one sentence, then ask for one piece of evidence.','Could the interviewer repeat your main point?'],
  scoping: ['Defining the estimate','Agree on the geography, time period and exact quantity before estimating.','Are you counting trips, people or vehicles?'],
  segmentation: ['Making assumptions','Split the base into groups with different usage rates. Explain each rate.','Do the groups cover the base without double counting?'],
  arithmetic: ['Arithmetic and units','Write one line per calculation. Carry the units through every step.','Do the units cancel to leave exactly what was asked?'],
  sanity: ['Checking an estimate','Use a second method to estimate an upper bound.','If the result looks too high, which assumption would you revisit first?'],
};
export type Review = { id:string; rubric:string|null; scale:number|null; breakdown:Record<string,number>|null; verdict:string|null };
export type Format = 'case' | 'estimate';

// Most recent first. Never return scores, answers or a durable learner profile.
export function nextPractice(rows:Review[], format:Format) {
  const estimate = format==='estimate';
  const keys = estimate ? GUESSTIMATE_DIMENSIONS : Object.keys(SCORE_DIMENSION_MAX);
  const lows = new Map<string,{count:number;id:string}>();
  let reviewed=0;
  for (const row of rows.slice(0,5)) {
    if (!row.id || !row.breakdown || (row.rubric==='guesstimate')!==estimate ||
      ['off_topic','gibberish'].includes(row.verdict||'')) continue;
    if (estimate && row.scale!=null && ![100,5].includes(row.scale)) continue;
    const values=keys.map(k=>{
      const x=row.breakdown![k];
      const max=estimate ? (row.scale===100 ? GUESSTIMATE_DIMENSION_MAX : GUESSTIMATE_DIMENSION_MAX_LEGACY) : SCORE_DIMENSION_MAX[k];
      return {k,ratio:Number.isFinite(x) && x>=0 && x<=max ? x/max : NaN};
    });
    if(values.some(v=>!Number.isFinite(v.ratio))) continue;
    reviewed++;
    values.sort((a,b)=>a.ratio-b.ratio);
    const {k,ratio}=values[0];
    if (values[1].ratio===ratio || ratio>=0.9 || !drills[k]) continue;
    const hit=lows.get(k) || {count:0,id:row.id};
    hit.count++;
    lows.set(k,hit);
  }
  // Equal frequencies go to the most recent example.
  const top=Array.from(lows).sort((a,b)=>b[1].count-a[1].count)[0];
  if (!top) return {reviewed,focus:null};
  const [skill,{count,id}]=top;
  const [title,exercise,check]=drills[skill];
  return {reviewed,focus:{title,exercise,check,count,id,skill}};
}
export type Suggestion = ReturnType<typeof nextPractice>;

export function pickExercise<T extends {type:string;title:string}>(pool:T[],skill:string) {
  const topics:Record<string,RegExp>={
    quantitative:/profit|cost|margin|pricing|break.even/i, synthesis:/growth|entry|strategy/i,
    business_judgment:/entry|pricing|launch|investment/i, creativity:/growth|retention|declin/i,
    segmentation:/demand|users|passenger|people/i, arithmetic:/daily|per day|annual|year|month/i,
  };
  const match=topics[skill];
  return (match && pool.find(c=>match.test(c.title+' '+c.type))) || pool[0];
}
