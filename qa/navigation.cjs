// Offline navigation checks using real menus, local styles and fictional account data.
const {chromium}=require('playwright'),ts=require('typescript'),fs=require('node:fs'),assert=require('node:assert/strict');
const sources={'@/lib/incident-types':ts.transpileModule(fs.readFileSync('lib/incident-types.ts','utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}
}).outputText};
for(const name of ['app-nav','section-menu','us/shell/us-app-shell','incident-monitor']){
  sources['@/components/'+name]=ts.transpileModule(fs.readFileSync('components/'+name+'.tsx','utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.React,esModuleInterop:true}
  }).outputText;
}
async function run(browser,region){
 const page=await browser.newPage({viewport:{width:1280,height:720}});
 page.setDefaultTimeout(5000);
 const errors=[];
 page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)});
 await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<div id="app"></div>'}));
 await page.goto('https://test.invalid/');
 await page.addStyleTag({path:process.env.PRACTICE_CSS});
 await page.addScriptTag({path:'node_modules/react/umd/react.production.min.js'});
 await page.addScriptTag({path:'node_modules/react-dom/umd/react-dom.production.min.js'});
 await page.evaluate(({region,sources})=>{
   const real=React.createElement;
   const blank=()=>null,icon=()=>real('span',null,'*');
   const ui=new Proxy({}, {get:(_,k)=>k==='__esModule'?false:blank});
   let path='/dashboard',tab='',allowed=false;
   const mocks={'react':React,'react-dom':ReactDOM,'next/link':'a','next/navigation':{usePathname:()=>path,
    useRouter:()=>({}),useSearchParams:()=>new URLSearchParams(tab)},'@/components/user-context':{
    useUser:()=>({user:{id:'demo',name:'Student',points:1},tier:'free',isFree:true,isIntl:region==='US'})},
    '@/lib/interview-intelligence/useAccess':{useIIAccess:()=>allowed},'@/lib/after-onboarding':{isReturnDestination:()=>true},
    '@/lib/casebook/tree':{CASEBOOK_TREE:[{children:[{kind:'page',slug:'industry-primers/example',title:'Example'}]}]},
    '@/components/logo':()=>real('span',null,'MECE'),'@/components/us/brand':()=>real('span',null,'MECE'),
    '@/components/us/ui':{usButton:()=>''},'@/lib/supabase/client':{createClient:()=>({})},
    '@/components/theme-toggle':blank,'@/components/us/theme-button':blank,'@/components/tier-badge':blank,
    'lucide-react':new Proxy({},{get:()=>icon}),'@/lib/user-errors':{reportFault:(...args)=>window.faults.push(args)}};
   function get(name){
     if(mocks[name])return mocks[name];
     if(!sources[name])return ui;
     const e={};new Function('exports','require','process',sources[name])(e,get,{env:{}});return mocks[name]=e;
   }
   window.faults=[];
   window.fetch=async(url)=>new Response('example',{status:503,headers:{'X-MECE-Reported':url.endsWith('ack')?'1':'0'}});
   const root=ReactDOM.createRoot(document.querySelector('#app'));
   const Shell=get('@/components/'+(region==='IN'?'app-nav':'us/shell/us-app-shell')).default;
   const Monitor=get('@/components/incident-monitor').default;
   let i=0;
   window.show=(p,query='',access=false)=>{
      path=p;tab=query;allowed=access;
      root.render(real(React.Fragment,null, real(Monitor),real(Shell,{key:++i},
        real('div',{id:'content',className:'min-w-0 w-full'},'Dashboard'))));
   };
   window.show('/dashboard');
 },{region,sources});
 const nav=page.locator('aside[aria-label=Sections]');
 await nav.waitFor();
 assert.equal(await nav.locator('[aria-current=page]').count(),1);
 assert.equal(await nav.locator('[href="/resume"]').count(),region==='US'?0:1);
 assert.equal(await nav.locator('[href="/interview-intelligence"]').count(),0);
 const content=page.locator('#content');
 const before=await content.boundingBox();
 assert.ok(before.x>=210 && before.width>=980);
 await page.getByRole('button',{name:'Hide menu'}).press('Enter');
 await nav.waitFor({state:'detached'});
 assert.ok((await content.boundingBox()).width>before.width);
 await page.evaluate(()=>window.show('/practice','tab=guesstimates',true));
 await page.getByRole('button',{name:'Show menu'}).click();
 await nav.waitFor();
 assert.equal(await nav.locator('[aria-current=page]').getAttribute('href'),'/practice?tab=guesstimates');
 if(region==='IN'){
   assert.equal(await nav.locator('[href="/interview-intelligence"]').count(),1);
   await nav.locator('summary').click();
   assert.ok(await nav.getByText('Example').isVisible());
 }
 for(const width of [1440,1024,390,320]){
   await page.setViewportSize({width,height:760});
   assert.equal(await nav.isVisible(),width>=(region==='US'?1024:1280));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),region+' width '+width);
 }
 await page.setViewportSize({width:1440,height:760});
 await page.evaluate(()=>window.show('/cases/example'));
 await nav.waitFor({state:'detached'});
 assert.equal(await page.getByRole('button',{name:'Hide menu'}).count(),0);
 const results=await page.evaluate(async()=>{
   const response=await fetch('/api/example');
   await fetch('/api/ack');await fetch('/api/incidents');await fetch('https://external.invalid/');
   return [await response.text(),window.faults];
 });
 const detail={screen:'home',signal:'website API',status:503};
 assert.deepEqual(results,['example',[['service',undefined,false,detail],['service',undefined,true,detail]]]);
 assert.deepEqual(errors,[]);
 await page.close();
 console.log(region+' passed navigation, keyboard toggle, saved preference, access gates, practice width and incident monitor');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PRACTICE_CHROME||undefined});
 try{for(const region of ['IN','US']) await run(browser,region);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
