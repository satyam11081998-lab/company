// Exercise the actual TS handlers without sending requests to users, Telegram or Supabase.
const ts = require('typescript'), fs = require('node:fs'), assert = require('node:assert/strict');
const secret = 'private@example.invalid';
const alerts = [], logs = [];
const origin = 'https://mece.invalid';
const location = {origin, href: origin+'/us/insights/'+secret, pathname: '/us/insights/'+secret};
const env = {NEXT_PUBLIC_SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:secret,NODE_ENV:'production'};
const listeners = {};
const window = {
  location, navigator:{userAgent:'Chrome/133 Android ' + secret},
  addEventListener:(name,fn)=>{listeners[name]=fn}, removeEventListener:(name)=>delete listeners[name],
  fetch:async()=>{throw Error('Network disabled')}, matchMedia:()=>({matches:false})
};
const forbidden = new DOMException('Access to storage denied '+secret,'SecurityError');
const storage = {getItem(){throw forbidden},setItem(){throw forbidden}};
const imports = {
  'next/server':{NextResponse:Response},'next/navigation':{usePathname:()=>'/glossary'},
  'react':{useEffect:f=>f(),useState:v=>[v,()=>{}],useCallback:f=>f,useRef:v=>({current:v})},
  'lucide-react':{},'@/lib/market':{REGION_COOKIE:'market'},
  '@/lib/telegram':{notifyAdmin:async text=>{alerts.push(text);return true}},
  '@/lib/crm/server/svc':{createServiceClient:()=>({from:()=>({insert:async()=>({})})})}
};
function load(file, fetch=window.fetch, overrides={}) {
  const js = ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{
    module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2020, jsx:ts.JsxEmit.ReactJSX
  },fileName:file}).outputText;
  const out = {}, scope={exports:out,require:key=>imports[key],process:{env},fetch,window,location,
    document:{readyState:'complete',cookie:''},navigator:window.navigator,localStorage:storage,sessionStorage:storage,
    console:{error:(...args)=>logs.push(args)},...overrides};
  new Function(...Object.keys(scope),js)(...Object.values(scope));
  return out;
}
function post(path, data) {
  const body=JSON.stringify(data);
  return new Request(origin+path,{method:'POST',body,headers:{origin,'content-type':'application/json','content-length':String(Buffer.byteLength(body))}});
}
async function browser() {
  const types = imports['@/lib/incident-types'] = imports['./incident-types'] = load('lib/incident-types.ts');
  for(const [path,screen] of [['/us','home'],['/us/learn/x','learn'],['/insights/a','insights'],['/us/leaderboard','leaderboard'],
      ['/gd-briefs/a','briefs'],['/learn-static/x','learn'],['/p/123','shared'],['/'+secret,'other']]) assert.equal(types.screenFor(path),screen);
  const {POST} = load('app/api/incidents/route.ts');
  const files = '0123456789abcdef', file = origin+'/_next/static/chunks/app/layout-'+files+'.js?token='+secret;
  let context = types.pageContext({name:'Error',message:secret,stack:'Error: '+secret+'\n at object.fn ('+file+':12:500)'},'boundary');
  assert.equal(context.bundle,files+':12:500');
  assert.equal(context.browser,'Chrome');
  assert.equal(context.platform,'Android');
  assert.equal(context.screen,'insights');
  assert.equal(types.pageContext(new Error('Loading chunk 987 failed'),'promise').signal,'chunk load');
  assert.equal(types.pageContext(forbidden,'window').signal,'storage blocked');
  assert.equal(types.pageContext(null,'window',{message:'Script error.'}).signal,'opaque script');
  assert.equal(types.pageContext(null,'window',{filename:'chrome-extension://id/path.js'}).source,'extension');
  assert.equal(types.pageContext(null,'window',{filename:file.replace(origin,'https://third.invalid'),lineno:1,colno:1}).bundle,undefined);
  for(const key of ['source','platform','browser','trap','bundle','message','stack','info']) {
    const res = await POST(post('/api/incidents',{area:'website',kind:'page',...context,[key]:secret}));
    assert.equal(res.status,400);
  }
  assert.equal(alerts.length,0);
  const payloads=[],pending=[];
  window.fetch = async (_,opts)=>{
    payloads.push(JSON.parse(opts.body));
    const p=POST(post('/api/incidents',payloads.at(-1))); pending.push(p);return p;
  };
  imports['@/lib/user-errors']=load('lib/user-errors.ts');
  load('components/incident-monitor.tsx').default();
  listeners.unhandledrejection({reason:new DOMException('stop','AbortError')});
  listeners.error({error:{digest:'NEXT_REDIRECT;'+secret}});
  listeners.error({message:'ResizeObserver loop completed with undelivered notifications.'});
  listeners.error({message:secret,error:new TypeError('Cannot read properties of undefined '+secret),filename:file,lineno:1,colno:321});
  await Promise.all(pending);
  assert.equal(alerts.length,2);
  assert.match(alerts[0],/MEDIUM.*\n.*\ninsights \| resize loop/);
  assert.match(alerts[1],/HIGH.*\n.*\ninsights \| undefined property/);
  assert.match(alerts[1],/0123456789abcdef:1:321 \| Chrome \| Android/);
  assert.equal(payloads.length,2);
  assert.ok(!JSON.stringify([payloads,alerts,context,logs]).includes(secret));
  load('components/mobile-desktop-banner.tsx').default();
  const nav = {userAgent:'Chrome',get serviceWorker(){throw forbidden}};
  load('components/pwa/pwa-provider.tsx',undefined,{navigator:nav}).default();
}
async function ingest() {
  imports['@/lib/server-incidents']=load('lib/server-incidents.ts');
  const track=fetch=>load('app/api/track/route.ts',fetch).POST;
  const batch=()=>post('/api/track',{events:[null,{kind:'view',uid:'malformed',path:'/a\0',ingest_id:secret},
    {kind:'leave',dur:42},{kind:'action',action:'start'}]});
  const calls = [], entries=new Set();
  const handler=track(async (url,init)=>{
    const rows=JSON.parse(init.body);
    calls.push({url,init,rows});
    for(const row of rows) entries.add(row.ingest_id);
    if(calls.length===1) throw Error('response lost');
    return new Response(null,{status:201});
  });
  assert.deepEqual(await (await handler(batch())).json(),{ok:true});
  assert.equal(calls.length,3);
  assert.equal(entries.size,3);
  assert.equal(calls[0].init.body,calls[2].init.body);
  assert.equal(calls[0].rows[0].user_id,null);
  assert.equal(calls[0].rows[0].path,'/a');
  assert.ok(!entries.has(secret));
  for(const {url,init} of calls){
    assert.equal(new URL(url).searchParams.get('on_conflict'),'ingest_id');
    assert.match(init.headers.Prefer,/resolution=ignore-duplicates/);
    assert.ok(init.signal);
  }
  assert.equal(alerts.length,2);
  const single=()=>post('/api/track',{kind:'view'});
  let n=0;
  await track(async()=> ++n===1 ? new Response(null,{status:503}) : new Response(null,{status:201}))(single());
  assert.equal(n,2);
  assert.equal(alerts.length,2);
  let rejects=0;
  await track(async()=>{rejects++;return Response.json({code:'23503',message:secret},{status:409})})(single());
  assert.equal(rejects,1);
  assert.match(alerts.at(-1),/23503 \| upstream HTTP 409/);
  let failures=0;
  await track(async()=>{failures++;throw new Error(secret,{cause:{code:'ECONNRESET'}})})(single());
  assert.equal(failures,2);
  assert.match(alerts.at(-1),/attempt 2 \| transport/);
  assert.match(alerts.at(-1),/ECONNRESET/);
  delete env.SUPABASE_SERVICE_ROLE_KEY;
  assert.deepEqual(await (await handler(single())).json(),{ok:false});
  assert.match(alerts.at(-1),/Missing analytics configuration/);
  assert.ok(!JSON.stringify([alerts,logs]).includes(secret));
}
(async()=>{
  await browser();await ingest();
  console.log('Passed restricted browsers, crash classification, redaction, validation, independent writes, bounded retries and lost-ack deduplication.');
})().catch(e=>{console.error(e);process.exitCode=1});
