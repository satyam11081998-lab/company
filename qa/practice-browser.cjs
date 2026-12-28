// Local UI smoke tests. Uses offline React, a fake save adapter and fictional inputs.
// No network, sign-in, AI call, clipboard write or production database.
const { chromium } = require('playwright');
const ts = require('typescript'), fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const css = process.env.PRACTICE_CSS;
const output = process.env.PRACTICE_SCREEN_DIR;
const bundle = {};
for (const name of ['components/results/charts/case-visuals','components/results/results-deck','components/results/charts/primitives','lib/practice/review','lib/practice/mode','lib/practice/follow-up','components/practice/follow-up','components/practice/coach-focus','components/practice/skill-retry','components/solve/map-preview','components/solve/structure-tree','components/practice/practice-review','components/resume/bullet-lab']) {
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
  await page.evaluate(()=>{window.react=window.React});
  await page.addScriptTag({path:'node_modules/lucide-react/dist/umd/lucide-react.min.js'});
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
    const mocks={'@/lib/user-errors':{studentError:()=> 'Please try again.'},'react':React,'@/lib/supabase/client':{createClient},'@/components/ui/button':{Button},
      'lucide-react': window.LucideReact, 'next/link':'a','@/components/dictation-button':()=>null,
      '@/lib/api':{generatePoints:async()=>({options:[{text:'Coordinated 5 speakers and 30 volunteers',rationale:'I added 30 as an example. Replace this number.',without_examples:'Coordinated 5 speakers and volunteers'}]})}};

    function load(name) {
      if(name==='./charts/case-visuals')name='@/components/results/charts/case-visuals';
      if(name==='./primitives'||name==='./charts/primitives')name='@/components/results/charts/primitives';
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
    window.driver=()=>root.render(React.createElement(load('@/components/results/charts/case-visuals').default,
      {visuals:[{kind:'tree',title:'Worked answer',root:{label:'Demand',children:[{label:'Users'},{label:'Trips per user'}]}}]}));
    window.live=()=>root.render(React.createElement(load('@/components/solve/structure-tree').default,{
      root:{id:'__root',label:'Estimate demand',children:Array.from({length:9},(_,i)=>({
        id:'b'+i,label:'Region '+i,children:[{id:'c'+i,label:'Demand per vehicle per day',value:'60 trips/day'}]
      }))},activeId:'c8',onSelect:n=>window.picked=n.id
    }));
    const fill=CanvasRenderingContext2D.prototype.fillText;
    window.drawn=[];
    CanvasRenderingContext2D.prototype.fillText=function(t,...rest){window.drawn.push(t);return fill.call(this,t,...rest)};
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
    window.showDeck=(ranked,missing=false)=>{
      const rootEl=document.getElementById('app');
      rootEl.style.maxWidth='1152px';
      const bars=[{label:'Communication',available:10,earned:3},{label:'Demand structure',available:30,earned:18},
        {label:'Arithmetic',available:15,earned:15},{label:'Assumptions',available:25,earned:16},{label:'Synthesis',available:20,earned:14}];
      const notes=[{label:'Communication',gap:'Name the unit each time.'},
        {label:'Demand structure',evidence:'You used 30% of the population.',gap:'A rider can take several trips.',
          toImprove:'Separate daily riders from trips per rider.'}];
      const reasoning=React.createElement(load('@/components/practice/practice-review').default,{
        review:r,title:'Number of e-rickshaws in Delhi',sizing:true});
      root.render(React.createElement(load('@/components/results/results-deck').default,{
        key:ranked+'-'+missing,reasoning:missing?null:reasoning,mapSteps:frames.length,ranked,
        score:ranked?66:0,scale:100,caseTitle:'How many e-rickshaws operate in Delhi?',
        summary:'You linked daily demand to vehicle capacity. Explain how often each rider travels before you calculate demand.',
        bars:ranked&&!missing?bars:[],bridge:ranked&&!missing?bars.map(b=>({...b,lost:b.available-b.earned})):[],
        radar:ranked&&!missing?bars.map(b=>({...b,short:b.label,value:b.earned/b.available,detail:b.earned+' marks'})):[],
        redFlags:[],dimensionNotes:missing?[]:notes,visuals:[],strengths:['Matched daily units.'],improvements:['Check the trip frequency.'],
        finalRecommendation:'Check peak capacity.',attemptId:'sample',
        yourLine:{exchanges:[{turnId:'first',turn:1,you_asked:turns[0].content,interviewer_said:'How did you get there?',
          stronger_version:'I will multiply daily riders by trips per rider to get total rides.',why:'One rider may take a return trip.'}]},
        topCandidate:{walkthrough:'Begin with demand and check against supply.'}
      }));
    };
    window.view('map');
  },bundle);
  const button = name=>page.getByRole('button',{name,exact:true});
  const text=async()=>page.locator('body').innerText();
  const capture=async name=>{await page.waitForTimeout(420);if(output)await page.screenshot({path:path.join(output,name+'-'+width+'.png')})};
  await page.evaluate(()=>window.driver());
  await button('Show outline').click();
  assert.match(await text(),/Trips per user/);
  await button('Show diagram').click();
  await button('Open full screen').click();
  assert.equal(await button('Share map').count(),0);
  await page.keyboard.press('Escape');
  await page.getByRole('dialog',{name:'Full screen reasoning map'}).waitFor({state:'hidden'});
  await page.evaluate(()=>window.live());
  await button('Region 8').waitFor();
  const canvas=()=>page.getByRole('region',{name:'Reasoning map canvas'}).last();
  const treeWidth=()=>canvas().locator('.mece-tree').evaluate(el=>el.getBoundingClientRect().width);
  await canvas().waitFor();
  const initial=await treeWidth();
  assert.ok(initial>1500);
  assert.equal(await button('Share map').count(),0);
  await button('Zoom in').click();
  assert.ok((await treeWidth())>initial);
  await button('Zoom out').click();
  assert.equal(await treeWidth(),initial);
  await button('Fit').click();
  await page.waitForFunction(()=>{const el=document.querySelector('[aria-label="Reasoning map canvas"]');return el.scrollWidth<=el.clientWidth+2&&el.scrollHeight<=el.clientHeight+2});
  await button('Reset zoom to 100%').click();
  await button('Open full screen').click();
  const modal=page.getByRole('dialog',{name:'Full screen reasoning map'});
  await modal.waitFor();
  assert.equal(await modal.evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
  assert.equal(await modal.locator('.mece-tree').getByRole('button').count(),18);
  await capture('live-full');
  const overview=modal.getByRole('button',{name:/Map overview/});
  if(width<=390){
    const before=await canvas().evaluate(el=>el.scrollLeft);
    assert.ok(before>0);
    await overview.click({position:{x:7,y:12}});
    assert.ok(await canvas().evaluate(el=>el.scrollLeft)<before);
  }
  await modal.getByRole('button',{name:'Collapse all'}).click();
  assert.equal(await modal.locator('.mece-tree').getByRole('button').count(),9);
  await modal.getByRole('button',{name:'Expand all'}).click();
  await modal.getByRole('button',{name:'Region 8',exact:true}).click();
  assert.equal(await page.evaluate(()=>window.picked),'b8');
  await page.keyboard.press('Escape');
  await modal.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
  await page.evaluate(()=>window.view('map'));
  await button('Share map').waitFor();
  await button('Open full screen').click();
  await modal.getByRole('slider').press('Home');
  await modal.getByText('1 / 2',{exact:false}).waitFor();
  await modal.getByRole('slider').press('End');
  await modal.getByRole('button',{name:'Vehicles, 105,000'}).click();
  await modal.getByRole('button',{name:'Collapse branch'}).click();
  await modal.getByRole('button',{name:'Expand branch'}).click();
  await capture('review-full');
  if(width===320){
    await page.setViewportSize({width,height:568});
    await capture('review-short');
    assert.ok(await canvas().evaluate(el=>el.clientHeight)>=100);
    if(await overview.isVisible()){
      const a=await canvas().boundingBox(),b=await overview.boundingBox();
      assert.ok(b.y>=a.y+a.height,'overview covers the diagram');
    }
    await modal.getByRole('button',{name:'Fit',exact:true}).click();
    await page.waitForFunction(()=>{const el=document.querySelector('dialog[open] [aria-label="Reasoning map canvas"]');return el.scrollWidth<=el.clientWidth+2&&el.scrollHeight<=el.clientHeight+2});
    await capture('fit-short');
    await page.setViewportSize({width,height:1000});
  }
  await modal.getByRole('button',{name:'Share map'}).click();
  const preview=page.getByRole('dialog',{name:'Preview map image'});
  await preview.waitFor();
  const image=preview.locator('canvas');
  assert.ok(await image.evaluate(el=>el.clientWidth<=el.parentElement.clientWidth+1));
  await button('Enlarge image').click();await button('Fit image').click();
  const drawn=()=>page.evaluate(()=>window.drawn.join(' '));
  assert.doesNotMatch(await drawn(),/105,000|6.3 million|I assume|I estimate|sample|demo/);
  await preview.getByLabel('Include figures').check();
  assert.match(await drawn(),/105,000/);
  await page.evaluate(()=>window.drawn=[]);
  await preview.getByLabel('Use my labels').uncheck();
  assert.doesNotMatch(await drawn(),/Vehicles|Rides per/);
  await capture('share-preview');
  const downloaded=page.waitForEvent('download');
  await preview.getByRole('button',{name:'Save PNG'}).click();
  const file=await downloaded;
  assert.equal(file.suggestedFilename(),'MECE-reasoning-map.png');
  assert.equal(fs.readFileSync(await file.path()).subarray(1,4).toString(),'PNG');
  await page.keyboard.press('Escape');
  await preview.waitFor({state:'hidden'});
  await modal.getByRole('button',{name:'Close full screen'}).click();
  await modal.waitFor({state:'hidden'});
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
  const comparison=page.getByRole('region',{name:'Compare assumptions'});
  await comparison.getByRole('combobox').selectOption('capacity');
  const change=comparison.getByRole('slider');
  await change.focus();
  await change.press('End');
  assert.match(await comparison.innerText(),/87,500/);
  assert.match(await comparison.innerText(),/33.33% lower/);
  assert.match(await text(),/131,250/);
  await button('Reset preview').click();
  assert.equal(await change.inputValue(),'0');
  await change.press('End');
  await button('Apply to copy').click();
  assert.match(await comparison.innerText(),/87,500/);
  assert.equal(await change.inputValue(),'0');
  await button('Undo').click();
  assert.match(await comparison.innerText(),/131,250/);
  assert.equal(await page.evaluate(()=>window.written),undefined);
  const overflow=()=>page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1);
  assert.equal(await overflow(),false,'page overflow '+width);
  if(output)await page.screenshot({path:path.join(output,'practice-'+width+'.png'),fullPage:true});
  await button('Share map').click();
  await preview.waitFor();
  await page.evaluate(()=>window.drawn=[]);
  await preview.getByLabel('Include figures').check();
  assert.match(await drawn(),/131,250/);
  assert.doesNotMatch(await drawn(),/I assume|I estimate|sample|demo|Private working copy/);
  await preview.getByRole('button',{name:'Close preview'}).click();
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
  // Both screens show the same hint. Wait for the old, keyed input to
  // detach so text is entered into the newly mounted form.
  const previousAnswer=await ans.elementHandle();
  await page.evaluate(()=>window.runCheck(2));
  await previousAnswer.waitForElementState('hidden');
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
  await page.evaluate(()=>{window.location.hash='';window.showDeck(true)});
  const see=async id=>page.locator('#panel-'+id).waitFor({state:'visible'});
  const jump=async id=>{
    if(width>=1024 || !css)await page.locator('#tab-'+id).click();
    else await page.getByRole('combobox',{name:'Review section'}).selectOption(id);
    await see(id);
    assert.equal(await overflow(),false,'overflow in '+id+' at '+width);
  };
  const shot=async id=>{if(output)await page.screenshot({path:path.join(output,'deck-'+id+'-'+width+'.png'),fullPage:true})};
  await see('verdict');
  assert.match(await text(),/Demand structure cost 12 marks/);
  assert.equal(await overflow(),false);
  await shot('start');
  const first=page.locator('#panel-verdict').getByRole('button',{name:/Review your reasoning/});
  assert((await first.boundingBox()).y<400);
  await first.click();
  await see('review');
  await button('Edit a copy').click();
  await val.fill('36');
  const revision=page.getByPlaceholder('Write a stronger',{exact:false});
  await revision.fill('Keep this private change');
  await revision.press('ArrowLeft');
  await see('review');
  await page.getByLabel('Choose a branch').press('ArrowRight');
  await see('review');
  await page.getByLabel('Choose a branch').selectOption('capacity');
  await shot('edit');
  await jump('gaps');
  assert.match(await page.locator('#panel-gaps article').first().innerText(),/Demand structure[\s\S]*30%[\s\S]*trips per rider/);
  await shot('gaps');
  await jump('scorecard');
  await shot('scorecard');
  assert.match(await page.locator('#panel-scorecard dl').innerText(),/Demand structure[\s\S]*18\/30/);
  await jump('line');
  assert.match(await text(),/Try saying this[\s\S]*Why this helps/);
  assert.equal(await page.getByText('See turn 1 in context').getAttribute('href'),'/history/sample#turn-first');
  await shot('line');
  await jump('top');
  assert.match(await text(),/Begin with demand/);
  await jump('yours');
  assert.match(await text(),/Check peak capacity/);
  await jump('review');
  assert.equal(await val.inputValue(),'36');
  assert.equal(await revision.inputValue(),'Keep this private change');
  if(width>=1024){
    await page.locator('#tab-review').press('ArrowDown');
    await see('gaps');
    await page.locator('#tab-gaps').press('Home');
    await see('verdict');
  } else {
    await jump('verdict');
    await page.locator('#panel-verdict').getByRole('button',{name:'Your line',exact:true}).click();
    await see('line');
    await jump('verdict');
    await page.locator('#panel-verdict').getByRole('button',{name:'A stronger line',exact:true}).click();
    await see('top');
  }
  await page.evaluate(()=>{window.location.hash='review';window.showDeck(false)});
  await see('review');
  assert.equal(await page.locator('#tab-scorecard').count(),0);
  await jump('verdict');
  await shot('learning');
  await page.locator('#panel-verdict').getByRole('button',{name:/What to improve/}).click();
  await see('gaps');
  assert.match(await text(),/Name the unit each time/);
  assert.doesNotMatch(await text(),/marks lost|Where marks went|Scorecard|66\/100/);
  await page.evaluate(()=>window.showDeck(true,true));
  await page.getByText(/breakdown by skill was not recorded/).waitFor();
  assert.doesNotMatch(await text(),/Full marks|cost 0 marks/);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS',width,'results navigation, feedback, draft retention, map replay, edits, undo, conflict, save/update/delete, transcript links, fallback, retry, private sharing, CV editing, follow-ups, second-tab conflicts and opt-in coaching');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PRACTICE_CHROME || undefined});
 try{for (const width of [1280,390,320])await check(browser,width);}
 finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
