// Offline smoke tests for aggregate reports and on-demand practice. All inputs are fictional.
const {chromium}=require('playwright');
const ts=require('typescript'),fs=require('node:fs'),assert=require('node:assert/strict');
const sources={};
for(const name of ['lib/constants','lib/practice/next-practice','lib/crm/journeys','components/practice/next-practice','components/crm/insights/learning-metrics','components/crm/insights/journey-preview']){
  sources['@/'+name]=ts.transpileModule(fs.readFileSync(name+(name.startsWith('lib/')?'.ts':'.tsx'),'utf8'),
    {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
}
async function check(browser,width){
  const page=await browser.newPage({viewport:{width,height:840}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(5000);
  await page.route('**/*',r=>r.abort());
  await page.setContent('<main id="test" style="padding:16px;max-width:960px;margin:auto"></main>');
  await page.addStyleTag({path:process.env.PRACTICE_CSS});
  await page.addScriptTag({path:'node_modules/react/umd/react.production.min.js'});
  await page.addScriptTag({path:'node_modules/react-dom/umd/react-dom.production.min.js'});
  await page.evaluate(bundle=>{
    window.calls=0;
    const mocks={react:React,'next/link':'a','@/app/(app)/practice/suggest':{suggestPractice:async format=>{
      window.calls++;
      if(window.fail)throw Error('offline');
      const data={id:'saved',breakdown:{...get('@/lib/constants').SCORE_DIMENSION_MAX,quantitative:8}};
      return get('@/lib/practice/next-practice').nextPractice([data],format);
    }}};
    function get(name){
      if(mocks[name])return mocks[name];
      if(!bundle[name])throw Error('unmocked import '+name);
      const e={};new Function('exports','require','process',bundle[name])(e,get,{env:{}});return mocks[name]=e;
    }
    const root=ReactDOM.createRoot(document.getElementById('test'));
    const render=(name,props)=>root.render(React.createElement(get('@/components/'+name).default,props));
    const now=Date.now(),ids=Array.from({length:100},(_,i)=>String(i));
    const plan=get('@/lib/crm/journeys').journeyPreview;
    window.show=(name,allow=true)=>{
      if(name==='practice')return render('practice/next-practice',{tab:'all',sizing:'Market sizing',cases:[{type:'pricing',title:'Pricing question',id:'abc'}],estimates:[]});
      if(name==='metrics')return render('crm/insights/learning-metrics',{data:{
        at:new Date(now).toISOString(),synced:null,practice:{people:10,started:5,eligible:0,returned:0,one:4,multiDay:1,unmatched:0,stale:0},
        billing:{customers:1,repeat:0,changed:0,unknown:1,eligible:0,money:[{currency:'INR',paid:29900,orders:1,refunded:0,extras:2,extraPaid:3000}],mismatches:1,duplicates:0,missingReference:0},
        costs:{n:1,zero:0,excluded:0,gross:329,fees:6.58,ai:10,remaining:312.42,feePct:.02,usdInr:84},
        campus:{campuses:20,withActivity:4,linked:8,active:7,returning:5,explore:1,unassigned:0,open:1,pilots:1,won:0,lost:0,followUp:1}
      }});
      const users=new Map(ids.map(uid=>[uid,{id:uid,consent:'Given',basis:'Consent',optOut:'false'}]));
      const audience=plan({users,history:new Map()},{members:ids.map(id=>({id,created_at:new Date(now-36*3600000).toISOString(),marketing_opt_out:false,subscription_tier:'free'})),
        active:[],recent:[],cases:[],permissions:allow?ids.map(record_id=>({record_id,status:'given',created_at:new Date(now-1000).toISOString()})):[]},now);
      render('crm/insights/journey-preview',{data:audience});
    };
    window.show('practice');
  },sources);
  const button=name=>page.getByRole('button',{name,exact:true});
  const overflow=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'overflow '+width);
  await button('Cases').waitFor();
  assert.equal(await page.evaluate(()=>window.calls),0);
  await button('Cases').click();
  await page.getByText('Working with numbers').waitFor();
  assert.equal(await page.getByText('See the review').getAttribute('href'),'/results/saved');
  assert.equal(await page.getByText(/Try Pricing question/).getAttribute('href'),'/cases/abc');
  await overflow();
  await button('Clear suggestion').click();
  await page.getByText('See the review').waitFor({state:'hidden'});
  await button('Market sizing').click();
  await page.getByText(/Complete a scored attempt/).waitFor();
  await page.evaluate(()=>window.fail=true);
  await button('Cases').click();
  await page.getByText(/could not load/).waitFor();
  await page.evaluate(()=>window.show('metrics'));
  await page.getByText(/No eligible cohort/).waitFor();
  await page.getByText(/2 add-on receipts/).waitFor();
  await page.getByText(/1 open, including 1/).waitFor();
  await overflow();
  await page.evaluate(()=>window.show('journeys',false));
  await page.getByText(/No audience currently/).waitFor();
  assert.equal(await page.getByRole('button').count(),0);
  await overflow();
  await page.evaluate(()=>window.show('journeys'));
  await page.getByText(/No audience currently/).waitFor({state:'hidden'});
  const old=await page.locator('main').innerText();
  await page.getByRole('combobox').selectOption('10');
  assert.notEqual(await page.locator('main').innerText(),old);
  assert.equal(await page.getByRole('button').count(),0);
  await overflow();
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS',width,'opt-in, evidence links, clearing, error recovery, empty cohorts, campus and journey previews');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PRACTICE_CHROME||undefined});
 try{for(const w of [1280,390,320])await check(browser,w);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
