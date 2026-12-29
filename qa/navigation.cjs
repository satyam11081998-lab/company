// Offline navigation checks using real menus, local styles and fictional account data.
const {chromium}=require('playwright'),ts=require('typescript'),fs=require('node:fs'),assert=require('node:assert/strict');
const sources={'@/lib/incident-types':ts.transpileModule(fs.readFileSync('lib/incident-types.ts','utf8'),{
 compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}
}).outputText};
for(const name of ['app-nav','section-menu','student-account','us/art','us/brand','us/theme-button','theme-toggle','us/shell/us-app-shell','incident-monitor']){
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
 await page.evaluate(()=>{window.react=React});
 await page.addScriptTag({path:'node_modules/lucide-react/dist/umd/lucide-react.min.js'});
 if(process.env.PRACTICE_FONT){
   const font=fs.readFileSync(process.env.PRACTICE_FONT).toString('base64');
   await page.addStyleTag({content:"@font-face{font-family:Inter;src:url(data:font/woff2;base64,"+font+") format('woff2');font-weight:100 900}body{font-family:Inter,sans-serif}"});
 }
 await page.evaluate(({region,sources})=>{
   const real=React.createElement;
   const blank=()=>null,span=({children,className})=>real('span',{className:'inline-flex items-center justify-center '+className},children);
   const ui=new Proxy({}, {get:(_,k)=>k==='__esModule'?false:blank});
   let path='/dashboard',tab='',allowed=false,tier='pro',guest=false;
   const mocks={'react':React,'react-dom':ReactDOM,'next/link':'a','next/navigation':{usePathname:()=>path,
    useRouter:()=>({push:url=>window.url=url}),useSearchParams:()=>new URLSearchParams(tab)},'@/components/user-context':{
    useUser:()=>({user:{id:'demo',name:path==='/profile'?'An extremely long student name for profile testing':'Aditi Sharma',points:6536,is_guest:guest,subscription_expires_at:'2027-10-12T12:00:00Z'},tier,isFree:tier==='free',isIntl:region==='US'})},
    '@/lib/interview-intelligence/useAccess':{useIIAccess:()=>allowed},'@/lib/after-onboarding':{isReturnDestination:()=>true},
    '@/lib/casebook/tree':{CASEBOOK_TREE:[{children:[{kind:'page',slug:'industry-primers/example',title:'Example'}]}]},
    '@/components/logo':({full,className})=>real('span',{className,style:{width:full?234:100}},'MECE'),
    '@/components/ui/avatar':{Avatar:span,AvatarFallback:({children,className})=>span({children,className:'h-full w-full rounded-full '+className})},
    '@/components/us/ui':{usButton:()=>''},'@/lib/supabase/client':{createClient:()=>({})},
    'next-themes':{useTheme:()=>{const [resolvedTheme,set]=React.useState('light');return {
      resolvedTheme,setTheme:t=>{document.documentElement.classList.toggle('dark',t==='dark');set(t)}
    }}},'@/components/tier-badge':blank,
    '@/components/ui/dropdown-menu':{DropdownMenu:span,DropdownMenuTrigger:span,DropdownMenuContent:blank,DropdownMenuSeparator:blank,DropdownMenuItem:blank},
    'lucide-react':window.LucideReact,'@/lib/user-errors':{reportFault:(...args)=>window.faults.push(args)}};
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
   const Plan=get('@/components/student-account').ProfilePlan;
   let i=0;
   window.show=(p,query='',access=false,plan='pro',anonymous=false)=>{
      tier=plan;guest=anonymous;
      path=p;tab=query;allowed=access;
      ReactDOM.flushSync(()=>root.render(real(React.Fragment,null, real(Monitor),real(Shell,{key:++i},
        real('div',{id:'content',className:'min-w-0 w-full',style:{height:'2000px'}},path==='/profile'?real(Plan):'Dashboard')))));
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
 assert.ok(before.x>=210 && before.width>=980 && before.y===0);
 const button=name=>nav.getByRole('button',{name,exact:true});
 const points=nav.getByRole('link',{name:/6,536 points/});
 const shot=async name=>{
   if(!process.env.NAV_SHOTS)return;
   await page.mouse.move(312,22);
   await page.waitForTimeout(300);
   await page.screenshot({path:process.env.NAV_SHOTS+'/'+region+'-'+name+'.png',
     clip:{x:0,y:0,width:310,height:page.viewportSize().height}});
 };
 const onEdge=async name=>{
   const toggle=await button(name).boundingBox(),rail=await nav.boundingBox();
   assert.equal(toggle.y+toggle.height/2,page.viewportSize().height/2);
   assert.equal(toggle.x+toggle.width/2,rail.x+rail.width);
 };
 assert.equal(await page.locator('header:visible').count(),0);
 assert.equal(await points.getAttribute('href'),'/leaderboard');
 assert.equal(await nav.getByText('Manage plan').count(),0);
 assert.equal(await nav.getByText('Pro',{exact:true}).count(),1);
 assert.equal(await nav.locator('nav a:not(:has(svg))').count(),0);
 await page.evaluate(()=>document.fonts.ready);
 await onEdge('Hide menu');
 await shot('dashboard');
 await button('Switch to dark mode').click();
 await button('Switch to light mode').waitFor();
 await shot('dark');
 await button('Switch to light mode').click();
 if(region==='US'){
   const input=nav.getByRole('searchbox');
   await input.fill('retail & sizing');await input.press('Enter');
   assert.equal(await page.evaluate(()=>window.url),'/practice?q=retail%20%26%20sizing');
 }
 for(const title of ['Practice','Your progress','Read & learn']){
   const btn=button(title);
   const initial=await btn.getAttribute('aria-expanded');
   await btn.press('Space');
   assert.notEqual(await btn.getAttribute('aria-expanded'),initial);
   await btn.click();
   assert.equal(await btn.getAttribute('aria-expanded'),initial);
 }
 await button('Practice').click();
 await page.evaluate(()=>window.show('/dashboard'));
 await page.waitForFunction(()=>document.querySelector('[aria-controls=section-practice]')?.getAttribute('aria-expanded')==='false');
 assert.equal(await nav.locator('[href="/practice?tab=scored"]').isVisible(),false);
 await button('Hide menu').press('Enter');
 await button('Show menu').waitFor();
 assert.ok((await content.boundingBox()).width>before.width);
 await onEdge('Show menu');
 await shot('compact');
 assert.ok(await points.isVisible());
 await page.evaluate(()=>window.show('/practice','tab=guesstimates',true));
 await page.waitForFunction(()=>document.querySelector('aside [href="/practice?tab=guesstimates"][aria-current=page][title]'));
 await button('Show menu').click();
 await button('Practice').waitFor();
 assert.equal(await nav.locator('[aria-current=page]').getAttribute('href'),'/practice?tab=guesstimates');
 assert.equal(await button('Practice').getAttribute('aria-expanded'),'true');
 if(region==='IN'){
   assert.equal(await nav.locator('[href="/interview-intelligence"]').count(),1);
   await button('Read & learn').click();
   const reading=await button('Read & learn').boundingBox();
   const box=await nav.locator('nav').boundingBox();
   assert.ok(reading.y>=box.y && reading.y+reading.height<=box.y+box.height);
   await nav.locator('summary').click();
   assert.ok(await nav.getByText('Example').isVisible());
 }
 await page.evaluate(()=>window.scrollTo({top:500,behavior:'instant'}));
 await nav.locator('nav').evaluate(n=>n.scrollTop=n.scrollHeight);
 await onEdge('Hide menu');
 assert.equal((await nav.boundingBox()).y,0);
 assert.ok((await points.boundingBox()).y<page.viewportSize().height);
 await page.evaluate(()=>{scrollTo({top:0,behavior:'instant'});localStorage.clear();window.show('/history/demo')});
 await nav.locator('[href="/history"][aria-current=page]').waitFor();
 await shot('history');
 for(const tier of ['pro','lite','free']){
   await page.evaluate(t=>window.show('/profile','',false,t),tier);
   await page.locator('#plan').getByRole('link',{name:tier==='free'?'Compare plans':'Manage plan'}).waitFor();
   assert.equal(await content.locator('#plan a').getAttribute('href'),'/upgrade');
   assert.ok(await nav.locator('[href="/profile"]').evaluate(n=>n.scrollWidth<=n.clientWidth));
   assert.ok(await nav.locator('nav').evaluate(n=>n.scrollWidth<=n.clientWidth));
   assert.equal(await content.locator('#plan time').count(),tier==='free'?0:1);
   assert.equal(await nav.locator('[href="/upgrade"]').count(),tier==='pro'?0:1);
 }
 await page.evaluate(()=>window.show('/dashboard','',false,'free'));
 await nav.locator('[href="/dashboard"][aria-current=page]').waitFor();
 await shot('free');
 for(const width of [1916,1440,1280,1024,820,390,320]){
   await page.setViewportSize({width,height:760});
   const wide=width>=(region==='US'?1024:1280);
   assert.equal(await nav.isVisible(),wide);
   assert.equal(await page.locator('header:visible').count(),wide?0:1);
   if(width===320)await shot('phone');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),region+' width '+width);
   if(!wide)assert.ok(await page.locator('header').evaluate(el=>el.scrollWidth<=el.clientWidth),region+' header '+width);
 }
 await page.setViewportSize({width:1440,height:760});
 await page.evaluate(()=>window.show('/dashboard','',false,'free',true));
 await page.waitForFunction(()=>!document.querySelector('aside [href="/profile"]'));
 assert.equal(await page.locator('#plan').count(),0);
 if(region==='US')assert.ok(await nav.getByText('Create a free account').isVisible());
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
