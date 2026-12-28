// Run from the frontend root with node qa/practice-review.cjs.
// Pure regression checks and SSR tests with fabricated attempts. No credentials.
const fs = require('node:fs');
const ts = require('typescript');
const assert = require('node:assert/strict');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');

function load(file, mocks = {}) {
  const js = ts.transpileModule(fs.readFileSync(file,'utf8'), {
    compilerOptions: {module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2020, jsx:ts.JsxEmit.ReactJSX, esModuleInterop:true}
  }).outputText;
  const exp = {};
  new Function('exports','require',js)(exp, id => mocks[id] || require(id));
  return exp;
}
const {quantity, scenario, buildTree, framesOf, parseDraft, consistentFlags, linkExchanges, learningText} = load('lib/practice/review.ts');
const {starterHint,roleMatch} = load('lib/practice/mode.ts');
const nodes = [
  {id:'fleet',label:'Fleet',value:'105000'},
  {id:'demand',label:'Daily passenger rides',value:'6.3 million',parent:'fleet'},
  {id:'capacity',label:'Rides per vehicle per day',value:'60',parent:'fleet'}
];
const edits = [{nodes:nodes.slice(0,2),message:'u1'}, {nodes:[nodes[2]], message:'u2'}];
const frames = framesOf(nodes,edits);
assert.equal(frames.length,2);
assert.equal(frames[0].nodes.length,2);
assert.equal(frames[1].nodes[2].source,'u2');
assert.equal(framesOf(nodes,null)[0].base,true);
const draft = {fleet:{op:'/'},capacity:{value:'48'}};
assert.equal(buildTree(frames[1],draft).lookup.get('fleet').value,'131,250');
assert.equal(buildTree(frames[1],{}).lookup.get('fleet').value,'105000');
for (const x of ['0','60 rides','3,2','1/2','Infinity','0x40','','5e3']) {
  assert.equal(buildTree(frames[1],{...draft,capacity:{value:x}}).lookup.get('fleet').value,'Check inputs');
}
const original={fleet:{op:'/'}};
const reduced=scenario(frames[1],original,'fleet','capacity',-20);
assert.deepEqual([reduced.value,reduced.before,reduced.after,reduced.rate],['48','105,000','131,250',25]);
assert.deepEqual(original,{fleet:{op:'/'}});
assert.equal(scenario(frames[1],original,'fleet','demand',20).value,'7.56 million');
assert.equal(scenario(frames[1],original,'fleet','fleet',1),null);
assert.equal(scenario(frames[1],original,'fleet','demand',99),null);
assert.equal(scenario(frames[1],{},'fleet','capacity',20),null);
assert.equal(scenario(frames[1],{...original,capacity:{value:'0'}},'fleet','demand',20),null);
const nested=framesOf([...nodes,{id:'people',label:'Residents',parent:'demand',value:'21m'},{id:'rate',label:'Adoption',parent:'demand',value:'30%'}],[])[0];
const all={...original,demand:{op:'*'}};
const lower=scenario(nested,all,'fleet','rate',-20);
assert.deepEqual([lower.value,lower.end],['24%',84000]);
assert.equal(scenario(nested,original,'fleet','rate',-20),null);
assert.equal(scenario(nested,all,'fleet','demand',-20),null);
assert.equal(scenario(nested,all,'fleet','people',10).value,'23.1m');
console.log('PASS scenario replay, denominator direction, nested changes, unchanged source, units and missing inputs');
assert.equal(quantity('21m')*quantity('30%'),6300000);
assert.equal(quantity('1,05,000'),105000);
assert.equal(quantity('2.1 crore'),21000000);
assert.equal(learningText('Scored 66/100. You named the constraint.'),'You named the constraint.');
assert.equal(learningText('You got 66 marks.'),'');
assert.equal(learningText('Arithmetic (15/15). Check your units.'),'Check your units.');
assert.equal(learningText('15/15 = 1. Assume 60 rides per day.'),'15/15 = 1. Assume 60 rides per day.');
assert.deepEqual(consistentFlags(['Basic arithmetic was weak','Check assumptions'],true), ['Check assumptions']);
assert.equal(consistentFlags(['Wrong arithmetic'],false).length,1);
const cycle = framesOf([{id:'a',label:'a',parent:'b'},{id:'b',label:'b',parent:'a'},{id:'__proto__',label:'bad'}]);
assert.equal(buildTree(cycle[0],{}).lookup.size,2);
assert.deepEqual(parseDraft({other:{label:'bad'},fleet:{label:'ok'}},frames[1]), {fleet:{label:'ok'}});
const candidate = {role:'user',id:'c1',content:'What is our target margin?'};
const turns = [{role:'assistant',id:'c0',content:'What is the cost?'}, candidate, {role:'assistant',id:'c2',content:'Let us discuss demand.'}];
const ex = {you_asked:candidate.content,interviewer_said:'Invented reply',why:'You forgot margin'};
assert.match(linkExchanges([ex],turns)[0].why, /already asked/);
assert.equal(linkExchanges([ex],turns)[0].interviewer_said,turns[2].content);
assert.equal(linkExchanges([ex],[...turns,candidate]).length,0);
assert.equal(linkExchanges([{you_asked:'What is the cost?'}],turns).length,0);
assert.match(starterHint('Number of Delhi e-rickshaws','guesstimate','Price x demand'),/same period/);
assert.doesNotMatch(starterHint('Taxi revenue','guesstimate'), /unit serve/);
assert(roleMatch('Operations',{title:'Delhi e-rickshaws',type:'guesstimate'}));
assert(!roleMatch('Finance',{title:'Tea demand',type:'guesstimate'}));
const Empty=()=>null;
const deck = load('components/results/results-deck.tsx', {
  'next/link': Empty, './charts/primitives': load('components/results/charts/primitives.tsx'),
  './charts/case-visuals': Empty,
}).default;
const props={score:66,summary:'Good start',caseTitle:'Demand',scale:100,
  bars:[],bridge:[{lost:34,label:'Arithmetic',available:100}],redFlags:[],dimensionNotes:[],radar:[{},{},{}],
  strengths:[],improvements:[],visuals:[],caseType:'guesstimate'};
const html=ranked=>renderToStaticMarkup(React.createElement(deck,{...props,ranked}));
const learning = html(false), interview = html(true);
assert.match(learning,/Learning completed/);
assert.doesNotMatch(learning,/Where marks went|Scorecard|score-ring|66\/100|66 marks/);
assert.match(interview,/Where marks went/);
assert.match(interview,/score-ring/);
assert.match(interview,/Scorecard/);
const renderDeck = changes => renderToStaticMarkup(React.createElement(deck,{...props,...changes}));
const perfect = renderDeck({score:100,bridge:[{label:'Arithmetic',lost:0,available:100}]});
assert.match(perfect,/Where marks went/);
assert.match(perfect,/Full marks/);
assert.doesNotMatch(perfect,/cost 0 marks/);
const archive = renderDeck({bridge:[],radar:[]});
assert.match(archive,/Where marks went/);
assert.doesNotMatch(archive,/Full marks|cost 0 marks|Scorecard|Review your reasoning/);
assert.doesNotMatch(renderDeck({notScored:true}),/Where marks went|Scorecard|score-ring|66 marks/);
const chart = load('components/results/charts/primitives.tsx');
const bridgeMarkup = renderToStaticMarkup(React.createElement(chart.PointsBridge,{steps:[
  {lost:0.25,label:'Arithmetic',available:15},{lost:0.5,label:'Communication',available:20}
],total:100,finalScore:90}));
assert.match(bridgeMarkup,/Communication cost 0.5.*Arithmetic cost 0.25/);
assert.match(bridgeMarkup,/9\.25/);
for (const path of ['components/practice/practice-review.tsx','components/practice/skill-retry.tsx','components/practice/follow-up.tsx','components/practice/practice-return.tsx','components/practice/coach-focus.tsx']) {
  assert.doesNotMatch(fs.readFileSync(path,'utf8'),/#[a-fA-F\d]{6}\b|border-l-\d|(?:text|bg)-(?:red|blue|indigo|emerald)-\d/);
}
console.log('Practice regression checks passed. Learning, Interview, quoted turns, replay, input validation, role discovery and semantic colours.');

const {questionFor,taskFor,progress,parseAnswer}=load('lib/practice/follow-up.ts',{'./mode':load('lib/practice/mode.ts')});
const {focusFor}=load('components/practice/coach-focus.tsx',{
  '@/lib/practice/follow-up':{questionFor,progress,taskFor},
  '@/lib/supabase/client':{createClient:()=>{throw Error('unexpected call')}},
});
for(const task of ['capacity-v1','demand-v1','margin-v1','decision-v1']){
  const attempt_id='never-send-this-id';
  const first={attempt_id,task,action:'first',answer:questionFor(attempt_id,task).correct};
  const wrong={...first,answer:1000000};
  const hint={...first,action:'hint',answer:null};
  const retry={...first,action:'retry'};
  const focus=events=>focusFor(events,task);
  assert.equal(focus([]),null);
  assert.equal(focus([hint]),null);
  assert.equal(focus([{...first,task:'different'}]),null);
  assert.equal(focus([hint,first]).prompt,focus([first]).prompt);
  assert.equal(focus([retry,wrong]).prompt,focus([first,hint]).prompt);
  const prompts=new Set([[wrong],[first,hint],[first]].map(rows=>focus(rows).prompt));
  assert.equal(prompts.size,3);
  for(const prompt of prompts) assert.doesNotMatch(prompt,/never-send-this-id|1000000|[0-9]/);
}
console.log('PASS all four skills select distinct prompts for support, unaided practice and stretch.');
assert.equal(taskFor('How many rickshaws?','guesstimate'),'capacity-v1');
for(const title of ['Rickshaw fares in Delhi','Cars sold per year','Taxi costs','Bus ticket prices','Average fare for flights'])
  assert.equal(taskFor(title,'guesstimate'),'demand-v1');
assert.equal(taskFor('Pricing change','pricing'),'margin-v1');
assert.equal(taskFor('New product launch','launch'),'decision-v1');
for (const key of ['capacity-v1','demand-v1','margin-v1','decision-v1']){
  for(let i=0;i<100;i++){
    const q=questionFor('attempt-'+i,key);
    assert.deepEqual(q,questionFor('attempt-'+i,key));
    assert.ok(Number.isInteger(q.correct) && q.correct>=0);
    const nums = q.problem.replace(/,/g,'').match(/\d+/g)?.map(Number);
    if(key==='capacity-v1')assert.equal(q.correct,Math.ceil(nums[0]/(nums[1]*60*nums[2])));
    if(key==='margin-v1')assert.equal(q.correct,nums[0]-nums[1]-nums[2]);
    if(key==='demand-v1')assert.equal(q.correct,nums[0]*nums[1]/100*nums[2]*4);
    if(key==='decision-v1')assert.ok(q.choices[q.correct]);
    const first={task:key,action:'first',answer:q.correct};
    const retry={...first,action:'retry'};
    const hint={...first,action:'hint',answer:null};
    const wrong={...first,answer:q.correct+1};
    assert.equal(progress(q,[]).complete,false);
    assert.equal(progress(q,[hint]).complete,false);
    assert.equal(progress(q,[retry]).complete,false);
    assert.equal(progress(q,[wrong,first]).complete,false);
    assert.equal(progress(q,[first]).label,'First answer correct');
    assert.equal(progress(q,[hint,first]).label,'Solved with a hint');
    assert.equal(progress(q,[first,hint]).label,'First answer correct');
    assert.equal(progress(q,[wrong,retry]).label,'Solved after a retry');
  }
}
assert.equal(parseAnswer('1,05,000'),105000);
for(const input of ['','12.5','13.0','-1','1,5','1 2','1e1','1000001','12 credits'])
  assert.equal(parseAnswer(input),null);
console.log('400 follow-up combinations passed, including first answers, hinted answers and retries.');

// Exercise the server components with fabricated, owner-scoped query results.
// A real two-account migration test is still required before rollout.
async function testReturnFlow() {
  const date='2026-02-02T02:00:00.000Z';
  const saved = [
    {attempt_id:'old',updated_at:date,practice_check_events:[
      {action:'first',task:'margin-v1',answer:questionFor('old','margin-v1').correct,created_at:date}]},
    {attempt_id:'review',updated_at:date,practice_check_events:[]},
  ];
  const cases=[
    {attempt_id:'old',case_title:'Original profitability case',case_type:'profitability'},
    {attempt_id:'review',case_title:'E-rickshaws in Delhi',case_type:'guesstimate'}
  ];
  let user={id:'student'},unavailable=false,inaccessible=false,version=date,link='turn-1';
  const db={
    auth:{getUser:async()=>({data:{user}})},
    from(table){
      const filter={};
      return {
        select(fields){
          assert.doesNotMatch(fields,/\*|draft|revision|transcript|content|email|user_id/);
          return this;
        },
        eq(k,v){filter[k]=v;return this;},
        in(k,v){
          assert.equal(table,'attempt_history');
          assert.equal(filter.user_id,'student');
          assert.deepEqual(v,['old','review']);
          return {data:cases};
        },
        order(){
          if(table==='practice_check_events'){
            assert.equal(filter.attempt_id,'review');
            return {data:[],error:unavailable};
          }
          return this;
        },
        limit(n){
          assert.equal(n,8);
          assert.equal(table,'practice_reviews');
          assert.equal(filter.user_id,'student');
          return unavailable ? {error:true} : {data:saved};
        },
        maybeSingle(){
          assert.equal(table,'attempt_history');
          assert.deepEqual(filter,{user_id:'student',attempt_id:'review'});
          return {data:inaccessible ? null : cases[1]};
        },
      };
    }
  };
  const mocks={
    '@/lib/supabase/server':{createClient:()=>db},
    '@/lib/practice/follow-up':{questionFor,taskFor,progress},
    'next/link':({href,children})=>React.createElement('a',{href},children),
    'next/navigation':{notFound:()=>{throw Error('not found')},redirect:path=>{throw Error(path)}},
    '@/components/practice/follow-up':()=>null,
    '@/lib/practice/review-data':{loadReview:async(id,uid)=>{
      assert.equal(uid,'student'); assert.equal(id,'review');
      return {version,revision:'My own rewrite',revisionTurn:link,frames:[{nodes:[{id:'node',source:'turn-2'}]}],
        draft:{node:{note:'A different observation'}},turns:[
          {id:'turn-1',role:'user',content:'A source I chose'},
          {id:'turn-2',role:'user',content:'Other step'},
          {id:'turn-3',role:'assistant',content:'An interviewer comment'}]};
    }},
  };
  const Return=load('components/practice/practice-return.tsx',mocks).default;
  const render=async history=>renderToStaticMarkup(await Return({userId:'student',history,children:'Default'}));
  const dashboard=await render(false);
  assert.match(dashboard,/E-rickshaws in Delhi/);assert.match(dashboard,/Demand and capacity/);
  assert.doesNotMatch(dashboard,/profitability|First answer correct/);
  assert.match(dashboard,/history\/review\/check/);
  const history=await render(true);
  assert.match(history,/Original profitability case/);assert.match(history,/First answer correct/);
  saved[1].practice_check_events.push({action:'first',answer:0,task:'capacity-v1',created_at:date});
  assert.match(await render(false),/Try again/);
  saved[1].practice_check_events.push({action:'retry',answer:questionFor('review','capacity-v1').correct,task:'capacity-v1',created_at:date});
  assert.equal(await render(false),'Default');
  assert.match(await render(true),/Solved after a retry/);
  unavailable=true;
  assert.equal(await render(true),'Default');
  const Check=load('app/(app)/history/[attemptId]/check/page.tsx',mocks).default;
  const page=()=>Check({params:{attemptId:'review'}});
  const form=async()=>React.Children.toArray((await page()).props.children).find(el=>el.props.question).props;
  assert.equal((await form()).canSave,false);
  unavailable=false;
  assert.equal((await form()).earlier,'A source I chose');
  assert.equal((await form()).question.task,'capacity-v1');
  for (link of ['turn-3','missing',''])assert.equal((await form()).earlier,'');
  version=null;
  await assert.rejects(page,/history\/review#review/);
  inaccessible=true;
  await assert.rejects(page,/not found/);
  user=null;
  await assert.rejects(page,/login/);
  console.log('Server rendering checks passed for saved reviews, missing data, source attribution, sign-in and follow-up routes.');
}
testReturnFlow().catch(e=>{console.error(e);process.exitCode=1});

// Exercise the server/client boundary as well as the deck. All rows are fictional.
async function testResults() {
  const feedback={rubric:'guesstimate',scale:100,summary:'Scored 66/100. Check units.',
    breakdown:{scoping:70,structure:60,segmentation:60,arithmetic:100,sanity:55},
    dimension_feedback:{structure:{score:60,gap:'Structure (18/30). Explain occupancy.',to_improve:'Distinguish riders from trips.'},
      arithmetic:{evidence:'Arithmetic (15/15). Your division was consistent.'}}};
  const submission={id:'result',ranked:false,score:66,attempt_id:'attempt',feedback_json:feedback};
  const rows={submissions:submission,attempts:{submission_id:'result',final_recommendation:'Verify occupancy.'},
    attempt_messages:[{id:'one',role:'user',content:'I assume 60 trips.'}]};
  const db={
    auth:{getUser:async()=>({data:{user:{id:'owner'}}})},
    from(table){
      const filters={};
      return {select(){return this},eq(key,value){filters[key]=value;return this},
        order(){return this},data:rows[table],
        maybeSingle(){
          if(['submissions','attempts','practice_reviews','case_attempts'].includes(table))assert.equal(filters.user_id,'owner');
          return {data:rows[table]||null};
        }};
    }
  };
  const practice=load('lib/practice/review.ts');
  const mocks={
    'next/link':Empty,'next/navigation':{notFound:()=>{throw Error('missing result')}},
    '@/lib/practice/review':practice,'@/lib/supabase/server':{createClient:()=>db},
    '@/lib/supabase/service':{createServiceClient:()=>null},'@/lib/tier':{effectiveTier:()=> 'free',canSeeCaseFigures:()=>false},
    '@/lib/constants':load('lib/constants.ts'),'@/lib/dashboard/case-figures':{
      getCaseFigureKinds:async()=>['bar'],getCaseFigures:async(_db,_id,allowed)=>{assert.equal(allowed,false);return []}
    },
    '@/lib/scoring/apply-backstop':load('lib/scoring/apply-backstop.ts',{'./arithmetic-check':{}}),
    'next/link':'a','@/components/practice-offer':{Friends:()=>null},'@/components/results/results-deck':deck,'@/components/practice/practice-review':Empty,
    '@/components/linkedin-follow-unlock':{LinkedInFollowPrompt:Empty},'@/components/ui/button':{Button:Empty},
    '@/components/ui/card':{Card:Empty},'@/components/results/first-score-paywall':Empty,
    '@/components/badge-pill':Empty,'@/components/analytics/track-page-action':Empty
  };
  mocks['@/lib/practice/review-data']=load('lib/practice/review-data.ts',{...mocks,'./review':practice});
  const Result=load('app/(app)/results/[id]/page.tsx',mocks).default;
  const getProps=async()=>{
    const tree=await Result({params:{id:'result'}});
    return React.Children.toArray(tree.props.children.props.children).find(el=>el.type===deck).props;
  };
  let result=await getProps();
  assert.equal(result.score,0);
  assert.deepEqual(result.visuals,[]);
  assert.deepEqual(result.lockedFigureKinds,['bar']);
  for(const chart of ['bars','bridge','radar'])assert.deepEqual(result[chart],[]);
  assert.equal(result.finalRecommendation,'Verify occupancy.');
  assert.equal(result.reasoning.props.review.turns.length,1);
  assert.match(JSON.stringify(result.dimensionNotes),/Explain occupancy/);
  assert.doesNotMatch(JSON.stringify(result.dimensionNotes),/15\/15|18\/30|pct|score/);
  assert.equal(result.summary,'Check units.');
  submission.ranked=true;
  result=await getProps();
  assert.equal(result.bridge.find(d=>d.label.startsWith('Structure')).lost,12);
  assert.equal(result.bars.find(d=>d.label.startsWith('Arithmetic')).earned,15);
  assert.equal(result.bridge.reduce((n,d)=>n+d.lost,0),34);
  delete submission.ranked;
  feedback.scale=5;
  feedback.breakdown={scoping:3,structure:2,segmentation:4,arithmetic:5,sanity:3};
  assert.equal((await getProps()).bridge.find(d=>d.label.startsWith('Structure')).lost,18);
  delete feedback.breakdown.sanity;
  result=await getProps();
  assert.deepEqual(result.bridge,[]);
  assert.deepEqual(result.radar,[]);
  assert.equal(result.dimensionNotes.length,2);
  rows.attempts=null;
  assert.equal((await getProps()).reasoning,null);
  rows.submissions=null;
  await assert.rejects(getProps,/missing result/);
  console.log('Results page passed owner, mode, weighted losses, partial data, saved turn and legacy checks.');
}
testResults().catch(e=>{console.error(e);process.exitCode=1});
