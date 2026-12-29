// Offline contract and responsive tests with synthetic questions and saved feedback doubles.
const {chromium}=require('playwright'),ts=require('typescript'),fs=require('node:fs'),assert=require('node:assert/strict');
const files=['lib/welcome-name','lib/iris','lib/feedback','components/iris/iris-panel','components/iris/iris-mark','components/draggable-fab',
  'components/feedback/feedback-panel','components/feedback/feedback-launcher','components/feedback-prompt'];
const sources={};
for(const file of files) sources['@/'+file]=ts.transpileModule(fs.readFileSync(file+(file.startsWith('lib/')?'.ts':'.tsx'),'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.React,esModuleInterop:true}
}).outputText;
const help={};
new Function('exports',sources['@/lib/iris'])(help);
const indian=help.guides({market:'IN',signedIn:true}),us=help.guides({market:'US',signedIn:false});
assert.equal(us.plans.href,'/us/pricing');
assert.equal(indian.manage.href,'/profile#plan');
assert.equal(help.guides({market:'EU'}).referral,undefined);
for(const key of ['gd','cv','briefs','decks','college','intelligence','insights','cheat'])assert.equal(us[key],undefined);
for(const [key,g] of Object.entries(indian)) {
  assert.ok(/^\/(?!\/)|^mailto:team@mece\.in$|^#feedback$/.test(g.href),key);
  if(g.related)assert.ok(indian[g.related],key);
}
for(const [q,id] of [
  ['paisa kat gaya','payment'],['college email not verified','college'],['give feedback','feedback'],
  ['review my score','review'],['invite a friend','referral'],['Leaderboard','leaderboard'],
  ['forgot password','password'],['CV Pointer Lab','cv'],['Where is my reasoning tree?','map'],
  ['How many free cases?','free'],['I want a refund','refund'],['contact support','contact']
])assert.equal(help.localMatch(q),id,q);
async function test(browser,width,market){
 const page=await browser.newPage({viewport:{width,height:width===320?568:760}});
 const errors=[];
 page.setDefaultTimeout(5500);
 page.on('pageerror',err=>errors.push(err.message));
 await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<div id="app"></div>'}));
 await page.goto('https://test.invalid/dashboard');
 await page.addStyleTag({path:process.env.PRACTICE_CSS});
 if(process.env.PRACTICE_FONT) await page.addStyleTag({content:"@font-face{font-family:Inter;src:url(data:font/woff2;base64,"+fs.readFileSync(process.env.PRACTICE_FONT).toString('base64')+") format('woff2');font-weight:100 900}body{font-family:Inter,sans-serif}"});
 await page.addScriptTag({path:'node_modules/react/umd/react.production.min.js'});
 await page.addScriptTag({path:'node_modules/react-dom/umd/react-dom.production.min.js'});
 await page.evaluate(()=>{window.react=React});
 await page.addScriptTag({path:'node_modules/lucide-react/dist/umd/lucide-react.min.js'});
 await page.evaluate(({market,sources})=>{
   let path='/dashboard',user={user:{is_guest:false,full_name:'Aditi Singh'},market,tier:'pro'};
   window.actions=[];window.events=[];window.model='history';window.sendOK=false;
   const mocks={'@/lib/market':{REGION_COOKIE:'mece_rg'},'react':React,'react-dom':ReactDOM,'lucide-react':window.LucideReact,'next/link':'a',
     'next/navigation':{usePathname:()=>path},'@/components/user-context':{useOptionalUser:()=>user},
     'sonner':{toast:{}},'@vercel/analytics':{track:ev=>events.push(ev)},
     '@/lib/supabase/client':{createClient:()=>({
       auth:{getUser:async()=>({data:{user:{id:'fictional'}}})},
       from:table=>({insert:async row=>{window.rating={table,row};return {error:null}}})
     })}};
   function get(k){
     if(k in mocks)return mocks[k];
     if(!sources[k])throw Error('Unmocked module '+k);
     const out={};
     new Function('exports','require','process',sources[k])(out,get,{env:{NEXT_PUBLIC_API_URL:'https://backend.invalid'}});
     return mocks[k]=out;
   }
   window.fetch=async(url,opts)=>{
     const body=JSON.parse(opts.body);actions.push({url,body});
     if(url==='/api/feedback')return new Response('{}',{status:sendOK?201:503});
     if(model==='fail')throw Error('Simulated outage');
     if(model==='wait')return new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>reject(Error('Cancelled'))));
     return new Response(JSON.stringify({topic:model,source:'backup'}));
   };
   const api=get('@/components/feedback/feedback-launcher');
   const root=ReactDOM.createRoot(document.querySelector('#app'));
   window.render=(p,guest=false)=>{
     path=p;user=guest?null:{user:{is_guest:false,full_name:'Aditi Singh'},market,tier:'pro'};
     ReactDOM.flushSync(()=>root.render(React.createElement(guest?api.PublicIris:api.default,{key:p,completed:7})));
   };
   window.render('/dashboard');
 },{market,sources});
 const shot=async name=>{
   if(process.env.NAV_SHOTS) await page.screenshot({path:process.env.NAV_SHOTS+'/iris-'+width+'-'+name+'.png',
    clip:{x:Math.max(0,width-465),y:0,width:Math.min(width,465),height:page.viewportSize().height}});
 };
 const btn=name=>page.getByRole('button',{name,exact:true});
 const start=btn('Ask Iris, MECE support'),dialog=page.getByRole('dialog');
 const ask=async text=>{
   const input=page.getByRole('textbox',{name:'Ask about MECE'});
   await input.fill(text);await input.press('Enter');
 };
 const fit=async()=>{
   const b=await dialog.boundingBox();
   assert.ok(b.x>=0&&b.y>=0&&b.x+b.width<=page.viewportSize().width+1&&b.y+b.height<=page.viewportSize().height+1);
   assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth&&d.scrollHeight<=d.clientHeight+2));
 };
 await start.waitFor();
 await shot('launcher');
 if(width===1440){
   const pixels=()=>start.locator('canvas').evaluate(el=>el.toDataURL());
   await page.emulateMedia({reducedMotion:'reduce'});
   await page.waitForTimeout(100);
   const still=await pixels();
   await page.waitForTimeout(200);
   assert.ok(still===await pixels(),'reduced motion stays still');
   await page.emulateMedia({reducedMotion:'no-preference'});
   await start.hover();
   await page.waitForFunction(before=>document.querySelector('.iris-launch canvas').toDataURL()!==before,still);
   await page.mouse.move(0,0);
 }
 if(width===1440){
   const origin=await start.boundingBox();
   await page.mouse.move(origin.x+15,origin.y+15);
   await page.mouse.down();
   await page.mouse.move(1030,255,{steps:14});await page.mouse.up();
   assert.equal(await dialog.count(),0);
   await page.waitForFunction(()=>document.querySelector('button[aria-haspopup=dialog]').getBoundingClientRect().top<300);
   await page.setViewportSize({width:350,height:622});
   await page.waitForFunction(()=>document.querySelector('button[aria-haspopup=dialog]').getBoundingClientRect().right<=350);
   await page.setViewportSize({width,height:760});
   const moved=await start.boundingBox();
   await page.mouse.move(moved.x+15,moved.y+15);
   await page.mouse.down();await page.mouse.move(1130,590,{steps:5});await page.mouse.up();
 }
 assert.equal(await btn('Send feedback').count(),0);
 await start.click();await dialog.waitFor();await fit();await shot('start');
 assert.match(await dialog.innerText(),/How can I help, Aditi\?/);
 assert.doesNotMatch(await dialog.innerText(),/gemini|openai|provider|leave out personal|backend/i);
 const input=page.getByRole('textbox',{name:'Ask about MECE'});
 await input.fill('I need help');
 await dialog.locator('[data-motion="engaged"]').waitFor();
 await input.fill('');
 await dialog.locator('[data-motion="idle"]').waitFor();
 await btn('Help with this page').click();await page.getByRole('link',{name:'Open dashboard'}).waitFor();
 assert.equal(await page.evaluate(()=>actions.length),0);
 await ask('Where do I see my earlier practice conversations again?');
 await page.getByRole('link',{name:'Open history'}).waitFor();
 const request=await page.evaluate(()=>actions[0]);
 assert.equal(request.url,'https://backend.invalid/iris/help');
 assert.ok(!JSON.stringify(request).includes('Aditi'));assert.equal(request.body.market,market);assert.equal(request.body.previous,'dashboard');
 assert.deepEqual(Object.keys(request.body).sort(),['market','page','previous','question']);
 await fit();await shot('answer');
 await btn('No').click();await page.getByText('team@mece.in',{exact:true}).waitFor();
 await page.context().setOffline(true);
 await ask('Where can I look at a previous conversation?');
 await page.getByText('Showing saved MECE help').waitFor();
 await page.getByRole('link',{name:'Open history'}).waitFor();
 assert.equal(await page.evaluate(()=>actions.length),1);
 await page.context().setOffline(false);
 await ask('My email is jane@example.invalid and my OTP is 123456');
 await page.getByText(/Add a reply email/).waitFor();
 assert.equal(await page.evaluate(()=>actions.length),1);
 await page.evaluate(()=>window.model='fail');
 await ask('Can I see my reasoning tree from last week?');
 await page.getByText('Showing saved MECE help').waitFor();
 await page.getByRole('link',{name:'Find my conversation'}).waitFor();
 await page.evaluate(()=>window.model='__proto__');
 await ask('Where can I visit another website?');
 await page.getByText('I need a little more detail').waitFor();
 assert.equal(await dialog.locator('a[href^="https"]').count(),0);
 await page.evaluate(()=>window.model='wait');
 await ask('How can I see all my attempts?');
 await dialog.locator('[data-motion="thinking"]').waitFor();
 await btn('Send feedback').click();
 await page.getByLabel('Feedback message').waitFor();await fit();await shot('feedback');
 await btn('Something is broken').click();
 await page.getByLabel('Feedback message').fill('Example report');
 await page.getByLabel('Reply email (optional)').fill('tester@example.invalid');
 await btn('Send').click();
 await page.getByRole('alert').waitFor();
 assert.equal(await page.getByLabel('Feedback message').inputValue(),'Example report');
 await page.evaluate(()=>window.sendOK=true);
 await btn('Send').click();
 await btn('Done').waitFor();
 const reports=await page.evaluate(()=>actions.filter(x=>x.url==='/api/feedback'));
 assert.equal(reports.length,2);
 assert.deepEqual(reports[1].body,{category:'bug',message:'Example report',contact_email:'tester@example.invalid',website:'',path:'/dashboard',context:{referrer:'iris',viewport:width+'x'+page.viewportSize().height}});
 await btn('Done').click();await dialog.waitFor({state:'detached'});
 await start.click();await btn('Send feedback').click();await btn('Rate your practice').click();
 await btn('4 stars').click();await btn('Send feedback').click();await btn('Done').waitFor();
 const rating=await page.evaluate(()=>window.rating);
 assert.equal(rating.table,'feedback');assert.equal(rating.row.allow_testimonial,false);assert.equal(rating.row.rating,4);
 await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
 await page.evaluate(()=>document.documentElement.classList.add('dark'));
 await start.click();await dialog.waitFor();await shot('dark');
 await btn('Close Iris').click();
 await page.evaluate(()=>window.render('/cases/test'));await start.waitFor({state:'detached'});
 await page.evaluate(()=>window.render('/admin'));assert.equal(await start.count(),0);
 await page.evaluate(()=>window.render('/us/pricing',true));await start.click();
 await dialog.waitFor();assert.doesNotMatch(await dialog.innerText(),/Aditi/);
 await btn('Help with this page').click();
 assert.equal(await page.getByRole('link',{name:'Compare plans'}).getAttribute('href'),'/us/pricing');
 await btn('Close Iris').click();
 assert.ok(await page.evaluate(()=>events.every(e=>/^Iris [a-z ]+$/.test(e))));
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS Iris',width,market,'guides, safe links, privacy, interruption, feedback retry, rating consent, marketing and app routes');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PRACTICE_CHROME||undefined});
 try{for(const [width,m] of [[1440,'IN'],[390,'US'],[320,'EU']])await test(browser,width,m);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
