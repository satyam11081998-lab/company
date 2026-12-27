// Local UI smoke tests. Uses offline React, a fake save adapter and fictional inputs.
// No network, sign-in, AI call, clipboard write or production database.
const { chromium } = require('playwright');
const ts = require('typescript'), fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const css = process.env.PRACTICE_CSS;
const output = process.env.PRACTICE_SCREEN_DIR;
const bundle = {};
for (const name of ['lib/practice/review','lib/practice/mode','lib/practice/follow-up','components/practice/follow-up','components/practice/coach-focus','components/practice/skill-retry','components/solve/structure-tree','components/practice/practice-review','components/resume/bullet-lab']) {
  bundle['@/'+name] = ts.transpileModule(fs.readFileSync(name+(name.startsWith('lib/')?'.ts':'.tsx'),'utf8'), {
    compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}
  }).outputText;
}

async function check(browser, width) {
  const page = await browser.newPage({viewport:{width,height:1000}});
  const errors = [];
  page.on('pageerror',err=>errors.push(err.message));
  page.setDefaultTimeout(4500);
  await page.route('**/*',route=>route.abort());
  await page.setContent('<meta name="viewport" content="width=device-width"><main id="app" style="padding:16px;max-width:960px;margin:auto"></main>');
  if (css) await page.addStyleTag({path:css});
  if(process.env.PRACTICE_FONT) await page.addStyleTag({content:"@font-face{font-family:Inter;src:url(data:font/woff2;base64,"+fs.readFileSync(process.env.PRACTICE_FONT).toString('base64')+")}body{font-family:Inter,sans-serif}"});
  await page.addScriptTag({path:'node_modules/react/umd/react.production.min.js'});
  await page.addScriptTag({path:'node_modules/react-dom/umd/react-dom.production.min.js'});
  await page.evaluate(src=>{
    Object.defineProperty(navigator, 'clipboard', {value:{writeText:async text=>{window.copied=text}}});
    const createClient = ()=>({auth:{getSession:async()=>({data:{}})},from:table=>{
      if(table==='practice_check_events')return {
        async insert(row) {
          if(window.offline)return {error:{code:'offline'}};
          if(window.historyLog.find(e=>e.action===row.action))return {error:{code:'23505'}};
          window.historyLog.push({...row,created_at:new Date().toISOString()});
          return {};
        },
        select(cols){this.cols=cols;return this},
        eq(k,v){this[k]=v;return this},
        order(col,opts){
          if(this.action==='first')return this;
          return {data:opts?.ascending===false ? [...window.historyLog].reverse() : [...window.historyLog]};
        },
        limit(n){return this},
        async maybeSingle(){
          window.coachLookup.push([this.cols,this['practice_reviews.user_id'],this.task,this.action]);
          if(window.offline)return {error:{code:'offline'}};
          return {data:window.historyLog.find(e=>e.task===this.task && e.action==='first')};
        }
      };
      if (table !== 'practice_reviews') throw Error('An original record must never be written');
      const builder=(op,body)=>{
        const filters={};
        return {
          eq(name,value){filters[name]=value;return this},
          select(){return this},
          async single(){
            window.op=op;
            if(window.badSave || (op !== 'insert' && (filters.attempt_id!=='sample' || filters.user_id!=='demo' ||
               filters.updated_at!==window.written?.updated_at))) return {error:'conflict'};
            const row=op==='delete'?window.written:{...body,updated_at:new Date().toISOString()};
            window.written=op==='delete'?null:row;
            return {data:{updated_at:row.updated_at}};
          },
        };
      };
      return {insert:body=>builder('insert',body),update:body=>builder('update',body),delete:()=>builder('delete')};
    }});
    const Button=({variant,...props})=>React.createElement('button',{...props,className:'rounded-lg px-4 py-2 text-small font-medium '+(variant?'border border-border':'bg-primary text-primary-foreground')});
    const mocks={'react':React,'@/lib/supabase/client':{createClient},'@/components/ui/button':{Button},
      'lucide-react': new Proxy({},{get:()=>()=>null}), 'next/link':'a','@/components/dictation-button':()=>null,
      '@/lib/api':{generatePoints:async()=>({options:[{text:'Coordinated 5 speakers and 30 volunteers',rationale:'I added 30 as an example. Replace this number.',without_examples:'Coordinated 5 speakers and volunteers'}]})}};
    function load(name) {
      if(name==='./mode')name='@/lib/practice/mode';
      if(name==='./skill-retry')name='@/components/practice/skill-retry';
      if(mocks[name])return mocks[name];
      if(!src[name])throw Error('Missing fixture for '+name);
      const exp={};new Function('exports','require',src[name])(exp,load);mocks[name]=exp;return exp;
    }
    const {framesOf}=load('@/lib/practice/review');
    const nodes = [{id:'fleet',label:'Vehicles',value:'105,000'},
      {id:'demand',label:'Rides per day',value:'6.3 million',parent:'fleet'},
      {id:'capacity',label:'Rides per vehicle per day',value:'60',parent:'fleet'}];
    const turns=[{id:'first',content:'I estimate 6.3 million rides per day.',role:'user'},
      {id:'second',content:'I assume 60 rides per vehicle per day.',role:'user'}];
    const frames=framesOf(nodes,[{message:'first',nodes:nodes.slice(0,2)},{message:'second',nodes:nodes.slice(2)}]);
    const r={frames,turns,draft:{},revision:'',attemptId:'sample',userId:'demo',canSave:true};
    window.confirm = ()=>true;
    const root=ReactDOM.createRoot(document.getElementById('app'));
    window.historyLog=[];
    window.coachLookup=[];
    window.drafted=[];
    window.coach=key=>root.render(React.createElement(load('@/components/practice/coach-focus').default,{
      key,userId:'demo',title:'How many rickshaws operate in Delhi?',kind:'guesstimate',
      onDraft:prompt=>window.drafted.push(prompt),
    }));
    window.runCheck=(key,task='capacity-v1')=>{
      const question=load('@/lib/practice/follow-up').questionFor('sample',task);
      window.correct=question.correct;
      root.render(React.createElement(load('@/components/practice/follow-up').default,{key,id:'sample',question,events:[...window.historyLog],
        canSave:true, earlier:'My original reasoning',revised:'My private correction',revisionDate:'2025-01-01T00:00:00Z'}));
    };
    window.view=(key)=>key==='cv'?root.render(React.createElement(load('@/components/resume/bullet-lab').default)):
      root.render(React.createElement(load('@/components/practice/practice-review').default,{key,history:true,review:key==='legacy'?{...r,frames:framesOf(nodes),canSave:false}:r,title:'Number of e-rickshaws in Delhi',sizing:true}));
    window.view('map');
  },bundle);
  const button = name=>page.getByRole('button',{name,exact:true});
  const text=async()=>page.locator('body').innerText();
  await button('Previous').click();
  assert.match(await text(),/6.3 million rides per day/);
  await button('Next').click();
  assert.match(await text(),/I assume 60/);
  await button('Edit a copy').click();
  const val = page.getByLabel('Revised assumption');
  await val.fill('48');
  await page.getByLabel('Unit and period').fill('rides per vehicle per day');
  await page.getByLabel('Choose a branch').selectOption('fleet');
  await page.getByLabel('How do these branches combine').selectOption('/');
  assert.match(await text(),/131,250/);
  assert.match(await text(),/25% higher/);
  const overflow=()=>page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1);
  assert.equal(await overflow(),false,'page overflow '+width);
  if(output)await page.screenshot({path:path.join(output,'practice-'+width+'.png'),fullPage:true});
  await button('Undo').click();
  await page.getByLabel('How do these branches combine').selectOption('/');
  await button('View original').click();
  assert.doesNotMatch(await text(),/131,250/);
  await button('Return to edits').click();
  await page.getByPlaceholder('Write a stronger',{exact:false}).fill('Private explanation');
  await page.getByLabel('Compare with a turn',{exact:false}).selectOption('second');
  await page.evaluate(()=>window.badSave=true);
  await button('Save private copy').click();
  await page.getByText('Could not save',{exact:false}).waitFor();
  await page.evaluate(()=>window.badSave=false);
  await button('Save private copy').click();
  await page.getByText('Saved privately.',{exact:false}).waitFor();
  assert.equal(await page.evaluate(()=>window.written.draft.capacity.value),'48');
  assert.equal(await page.evaluate(()=>window.written.revision_turn_id),'second');
  assert.equal(await overflow(),false,'review turn selector '+width);
  await page.getByText('Can you apply this at an airport?').click();
  await button('180 lanes').click();
  assert.match(await text(),/per minute/);
  await button('3 lanes').click();
  assert.match(await text(),/900 ÷ 300/);
  await page.getByText('Preview a challenge',{exact:false}).click();
  await button('Copy question').click();
  const shared=await page.evaluate(()=>window.copied);
  assert.match(shared,/An airport/);assert.doesNotMatch(shared,/Private explanation|60 rides|sample|demo|3 lanes/);
  await page.getByPlaceholder('Write a stronger',{exact:false}).fill('Updated explanation');
  await button('Save private copy').click();
  assert.equal(await page.evaluate(()=>window.op),'update');
  assert.equal(await page.evaluate(()=>window.written.revision),'Updated explanation');
  await button('Delete copy').click();
  await page.getByText('Private copy deleted.',{exact:false}).waitFor();
  assert.equal(await page.evaluate(()=>window.written),null);
  await page.evaluate(()=>{window.location.hash='map-first'});
  await page.getByText('Map change 1 of 2').waitFor();
  await page.evaluate(()=>window.view('legacy'));
  await page.getByText('Final map only').waitFor();
  assert.equal(await button('Save private copy').count(),0);
  await page.evaluate(()=>window.view('cv'));
  await page.getByPlaceholder('e.g. Led',{exact:false}).fill('Coordinated 5 speakers and volunteers');
  await button('Generate bullets').click();
  await page.getByText(/I added 30/).waitFor();
  await button('Remove suggested figures').click();
  const editor=page.getByLabel('Edit CV draft');
  assert.equal(await editor.inputValue(),'Coordinated 5 speakers and volunteers');
  await editor.fill('Coordinated 5 speakers and 12 volunteers');
  await button('Copy').click();
  assert.equal(await page.evaluate(()=>window.copied),'Coordinated 5 speakers and 12 volunteers');
  assert.equal(await overflow(),false,'CV overflow '+width);
  await page.evaluate(()=>window.runCheck(1));
  const ans=page.getByLabel('Your answer in packers');
  await ans.waitFor();
  assert.doesNotMatch(await text(),/My private correction/);
  const correct=await page.evaluate(()=>String(window.correct));
  await ans.fill('3.5');
  await button('Check my answer').click();
  assert.match(await text(),/whole number/);
  await ans.fill(correct);
  await page.evaluate(()=>window.offline=true);
  await button('Check my answer').click();
  await page.getByRole('alert').waitFor();
  assert.equal(await ans.inputValue(),correct);
  await page.evaluate(()=>window.offline=false);
  await button('Show a hint').click();
  await page.getByText('Hint opened').waitFor();
  await page.evaluate(()=>window.runCheck(2));
  await page.getByText('Hint opened').waitFor();
  await ans.fill(correct);
  await button('Check my answer').click();
  await page.getByText('Solved with a hint').waitFor();
  assert.match(await text(),/My private correction/);
  assert.equal(await overflow(),false);
  if(output)await page.screenshot({path:path.join(output,'check-'+width+'.png'),fullPage:true});
  await page.evaluate(()=>{window.historyLog=[]; window.runCheck(3);});
  await ans.fill(correct);
  // Another tab already submitted an incorrect first answer.
  await page.evaluate(()=>window.historyLog.push({attempt_id:'sample',action:'first',task:'capacity-v1',answer:0,created_at:'2025-02-01'}));
  await button('Check my answer').click();
  await page.getByText('Try again',{exact:true}).first().waitFor();
  assert.doesNotMatch(await text(),/First answer correct/);
  await ans.fill(correct);
  await button('Try again').click();
  await page.getByText('Solved after a retry').waitFor();
  await page.evaluate(()=>window.coach('retry'));
  const suggest=button('Suggest a coaching prompt from my last check');
  await suggest.waitFor();
  assert.deepEqual(await page.evaluate(()=>window.coachLookup),[]);
  await suggest.click();
  await button('Add to my draft').waitFor().catch(async err=>{
    console.error(errors,await text(),await page.evaluate(()=>window.coachLookup));throw err;
  });
  assert.deepEqual(await page.evaluate(()=>window.coachLookup),[['attempt_id,practice_reviews!inner(user_id)','demo','capacity-v1','first']]);
  assert.deepEqual(await page.evaluate(()=>window.drafted),[]);
  assert.match(await text(),/Solved after a retry/);
  assert.equal(await overflow(),false);
  await button('Add to my draft').click();
  const draft=await page.evaluate(()=>window.drafted);
  assert.equal(draft.length,1);
  assert.match(draft[0],/check my units/);
  assert.doesNotMatch(draft[0],/demo|sample|My private|My original|[0-9]/);
  await page.evaluate(()=>{window.historyLog=[];window.coach('empty')});
  await suggest.click();
  await page.getByText(/No recent answer/).waitFor();
  await page.evaluate(()=>{window.offline=true;window.coach('offline')});
  await suggest.click();
  await page.getByText(/Could not load your last check/).waitFor();
  await page.evaluate(()=>window.offline=false);
  await page.evaluate(()=>{window.historyLog=[];window.runCheck(4,'decision-v1');});
  const which=await page.evaluate(()=>window.correct);
  await page.getByRole('radio').nth(which).check();
  await button('Check my answer').click();
  await page.getByText('First answer correct').waitFor();
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS',width,'map replay, edits, undo, conflict, save/update/delete, transcript links, fallback, retry, private sharing, CV editing, follow-ups, second-tab conflicts and opt-in coaching');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PRACTICE_CHROME || undefined});
 try{for (const width of [1280,390,320])await check(browser,width);}
 finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
