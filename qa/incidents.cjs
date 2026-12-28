// Deterministic simulations. No network, database, user data or message delivery.
const ts=require('typescript'),fs=require('node:fs'),assert=require('node:assert/strict');
function load(path,imports={},env={},fetch=()=>{throw Error('Network disabled');},window){
 const js=ts.transpileModule(fs.readFileSync(path+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 const out={};
 new Function('exports','require','process','fetch','window',js)(out,k=>imports[k],{env},fetch,window);
 return out;
}
(async()=>{
 const types=load('lib/incident-types'),requests=[],sent=[];
 const window={location:{pathname:'/cases/private-id'},fetch:async(url,init)=>{
   assert.equal(init.referrerPolicy,'origin'); requests.push([url,JSON.parse(init.body)]);return Response.json({notified:true});
 }};
 const ui=load('lib/user-errors',{'./incident-types':types},{},undefined,window);
 const sensitive='OpenAI insufficient_quota api_key sample@example.invalid';
 assert.equal(ui.studentError(Error(sensitive)),ui.retry);
 assert.equal(await ui.reportFault('service'),true);
 assert.deepEqual(requests,[['/api/incidents',{area:'practice',kind:'quota'}]]);
 assert.match(ui.studentError('Already submitted'),/already submitted/);
 assert.match(ui.studentError('',undefined,401),/sign in/);
 assert.match(ui.paymentError(),/charged/);
 assert.equal(ui.studentError({message:sensitive},'Cannot continue.'),'Cannot continue.');
 const env={TELEGRAM_BOT_TOKEN:'dummy',TELEGRAM_CHAT_ID:'dummy'};
 for(const [code,ack,expected] of [[200,true,true],[200,false,false],[502,true,false]]){
   const sender=load('lib/telegram',{},env,async()=>Response.json({ok:ack},{status:code}));
   assert.equal(await sender.notifyAdmin('offline'),expected);
 }
 const api=load('lib/interview-api',{'@/lib/user-errors':ui},{NEXT_PUBLIC_API_URL:'http://localhost'},async()=>Response.json({detail:sensitive},{status:502}));
 await assert.rejects(api.getAttempt('case','session'), e=>!e.message.includes('quota') && !e.message.includes('example.invalid'));
 const acknowledged=load('lib/interview-api',{'@/lib/user-errors':ui},{NEXT_PUBLIC_API_URL:'http://localhost'},
   async()=>Response.json({detail:sensitive},{status:502,headers:{'X-MECE-Reported':'1'}}));
 await assert.rejects(acknowledged.getAttempt('case','session'),e=>e.message===ui.reported);
 const stream=load('lib/interview-api',{'@/lib/user-errors':ui},{NEXT_PUBLIC_API_URL:'http://localhost'},
   async()=>new Response('event: error\ndata: '+sensitive+'\n\n',{headers:{'content-type':'text/event-stream'}}));
 let display;
 await stream.postMessageStream('case','session',{content:'example',kind:'answer'},{onError:value=>{display=value}});
 assert.equal(display,ui.retry);
 let state='locked',saved=new Set(),confirmed=true;
 const db={insert:async row=>{if(saved.has(row.key))return {error:{code:'23505'}};saved.add(row.key);return {};},
   update(row){const query={eq(){return this},gt(){return this},lt(){return this},select(){return this},
    maybeSingle(){if(state!=='requested')return {data:null};state=row.value.state;return {data:{key:'test'}}}};return query}};
 const {POST}=load('app/api/incidents/route',{'next/server':{NextResponse:Response},'@/lib/incident-types':types,
  '@/lib/crm/server/svc':{createServiceClient:()=>({from:()=>db})},
  '@/lib/telegram':{notifyAdmin:async message=>{sent.push(message);return confirmed}}});
 const call=(body,origin='https://www.mece.in')=>{
   const raw=JSON.stringify(body);
   return POST(new Request('https://www.mece.in/api/incidents',{method:'POST',body:raw,
    headers:{origin,'content-type':'application/json','content-length':String(raw.length)}}));
 };
 const good={area:'practice',kind:'service'};
 assert.equal((await call(good,'https://example.invalid')).status,403);
 for(const payload of [{...good,message:sensitive},{...good,screen:sensitive},{...good,status:200},{...good,signal:sensitive},{...good,kind:sensitive},{...good,area:sensitive},{kind:'diagnostic',area:'x'}])
   assert.equal((await call(payload)).status,400);
 const test={kind:'diagnostic'};
 assert.equal((await call(test)).status,404);
 assert.equal(sent.length,0);
 state='requested';
 await Promise.all([call(test),call(test)]);
 assert.equal(sent.length,1);assert.match(sent[0],/TEST ONLY/);
 assert.equal((await(await call(good)).json()).notified,true);
 assert.equal((await(await call(good)).json()).notified,false);
 confirmed=false;
 assert.equal((await(await call({...good,area:'voice'})).json()).notified,false);
 assert.equal(sent.length,3);
 confirmed=true;
 assert.equal((await(await call({...good,area:'account',screen:'login',signal:'database',status:503})).json()).notified,true);
 assert.match(sent.at(-1),/login \| database \| HTTP 503/);
 assert.equal(types.screenFor('/us/results/private'), 'results');
 assert.equal(types.screenFor('/' + sensitive), 'other');
 const ops=[];
 const svc=load('lib/server-incidents',{'@/lib/telegram':{notifyAdmin:async text=>{ops.push(text);return confirmed}}},{VERCEL_GIT_COMMIT_SHA:'abcdef012345'});
 const raw=Object.assign(new TypeError('PGRST205 '+sensitive),{statusCode:503});
 const failure=svc.withIncident('/api/razorpay/verify','POST',async()=>svc.atFailure(Response.json({error:sensitive},{status:500}),345,raw));
 const [first,second]=await Promise.all([failure(),failure()]);
 assert.equal(ops.length,1);
 assert.match(ops[0],/CRITICAL/);
 assert.match(ops[0],/route.ts:345/);
 assert.match(ops[0],/PGRST205/);
 assert.match(ops[0],/HTTP 503/);
 assert.match(ops[0],/abcdef0123/);
 assert.equal(first.headers.get('X-MECE-Reported'),'1');
 assert.equal(second.status,500);
 assert.ok(!(await first.text()).includes(sensitive));
 const ordinary=Response.json({error:'Invalid code'},{status:400});
 assert.equal(await svc.withIncident('/api/feedback','POST',async()=>ordinary)(),ordinary);
 const redirect={digest:'NEXT_REDIRECT;replace;/dashboard'};
 await assert.rejects(svc.withIncident('/api/feedback','GET',async()=>{throw redirect}),e=>e===redirect);
 assert.equal(ops.length,1);
 confirmed=false;
 const crashed=await svc.withIncident('/api/feedback','POST',async()=>{throw Error(sensitive)})();
 assert.equal(crashed.status,500);
 assert.equal(crashed.headers.get('X-MECE-Reported'),'0');
 assert.equal((await crashed.json()).error,ui.retry);
 await svc.reportServerIncident('/api/razorpay/webhook','POST','partial','Payment ledger write',raw,undefined,{payment:'pay_abc123456',order:sensitive});
 assert.match(ops.at(-1),/pay_abc123456/);
 assert.ok(!JSON.stringify(ops).includes('example.invalid'));
 assert.ok(ops.every(x=>x.length<=3900));
 assert.ok(!JSON.stringify(sent).includes('example.invalid'));
 console.log('Passed incident redaction, recovery, Telegram acknowledgement, origin, single-use test, duplicate and delivery failure checks.');
})().catch(e=>{console.error(e);process.exitCode=1});
