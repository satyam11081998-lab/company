// Offline stage, consent and rendering checks. No network or delivery adapters.
const fs=require('node:fs'),ts=require('typescript'),assert=require('node:assert/strict');
function load(name,mocks={}){
 const out={};
 const js=ts.transpileModule(fs.readFileSync(name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 new Function('exports','require','process',js)(out,k=>mocks[k]||{},{env:{}});
 return out;
}
const now=Date.parse('2026-12-28T12:00:00Z'),ago=d=>new Date(now-d*86400000).toISOString();
const engine=load('lib/lifecycle/recipients',{'@/lib/market':{contentMarketOf:m=>m},'@/lib/crm/journeys':load('lib/crm/journeys')});
const mail=load('lib/lifecycle/nudges');
const u={id:'u',email:'learner@example.invalid',name:'Student',market:'IN',created_at:ago(1.5),subscription_tier:'free',marketing_opt_out:false};
const event=d=>({user_id:'u',id:'e'+d,case_id:'c1',created_at:ago(d)});
const classify=(over={})=>engine.classify({users:[u],tasks:[{id:'c1',market:'IN',title:'Retail demand'}],sessions:[],submissions:[],recent:[],...over},'IN',now)[0];
assert.equal(classify().kind,'never_started');
assert.equal(classify({users:[{...u,marketing_opt_out:true}]}),undefined);
assert.equal(classify({sessions:[event(1)]}).kind,'abandoned');
assert.equal(classify({sessions:[event(.1)]}),undefined);
assert.equal(classify({sessions:[event(4)],submissions:[event(.3)]}),undefined);
assert.equal(classify({sessions:[event(5)],submissions:[event(3)]}).kind,'finished');
assert.equal(classify({submissions:[event(19)]}).kind,'returning');
assert.equal(classify({submissions:[event(2),event(3)]}).kind,'habit');
const plan={...u,subscription_tier:'pro',subscription_expires_at:ago(-20),subscription_started_at:ago(2)};
assert.equal(classify({users:[plan]}).kind,'plan_start');
assert.equal(classify({users:[{...plan,subscription_expires_at:ago(-3)}]}).kind,'renewal');
assert.equal(classify({recent:[{to_email:u.email,sent_at:ago(6),source_id:'lifecycle:abandoned'}]}),undefined);
assert.equal(classify({recent:[{to_email:u.email,sent_at:ago(8),source_id:'lifecycle:never_started'}]}),undefined);
const group=n=>Array.from({length:n},(_,i)=>({...event(4),user_id:'peer'+i}));
assert.equal(classify({sessions:[event(2)],submissions:[...group(9),...group(9)]}).peers,undefined);
const peerIds=new Set(group(10).map(s=>s.user_id));
assert.equal(classify({sessions:[event(2)],submissions:group(20)}).peers,undefined);
assert.equal(classify({peerIds:new Set(group(9).map(s=>s.user_id)),sessions:[event(2)],submissions:group(20)}).peers,undefined);
const proof=classify({peerIds,sessions:[event(2)],submissions:[...group(15),...group(9)]});
assert.equal(proof.peers,10);
assert.match(mail.renderNudge(proof,'IN','#').text,/10 other learners/);
for(const market of ['IN','US'])for(const kind of engine.kinds){
 const x=mail.renderNudge(mail.sampleNudge(kind,market),market,'https://example.invalid/unsubscribe');
 assert.equal((x.html.match(/<a /g)||[]).length,2);
 assert.ok(x.text.includes('https://example.invalid/unsubscribe'));
 assert.doesNotMatch(x.text,/free month|You scored|other learners|undefined/);
 assert.ok(x.subject.length<=78);
}
const runner=load('lib/lifecycle/run',{'./settings':{readLifecycleSettings:async()=>({mode:'manual',marketsIn:true,marketsUs:true,nudgesOn:true,testEmail:'test@example.invalid'})}});
runner.runLifecycle().then(result=>{
 assert.ok([...result.digests,...result.nudges].every(r=>r.sent===0 && r.ran===false));
 console.log('PASS 7 stages, 14 fictional templates, time and activity windows, consent, cooldown, anonymous counts and no scheduled test mail');
}).catch(e=>{console.error(e);process.exitCode=1;});
