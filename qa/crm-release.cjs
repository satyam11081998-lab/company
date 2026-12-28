// Offline release checks. No network, external clients, mail provider or real rows.
const ts=require('typescript'), fs=require('node:fs'), assert=require('node:assert/strict');
function load(name, mocks={}) {
  const js=ts.transpileModule(fs.readFileSync(name+'.ts','utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}
  }).outputText;
  const out={};
  new Function('exports','require','process','fetch',js)(out,id=>mocks[id]||{}, {env:{}},()=>{throw Error('Network call')});
  return out;
}
async function safeguards(){
  let mode='manual';
  const settings={readLifecycleSettings:async()=>({mode,testEmail:'preview@example.invalid'})};
  const guard=load('lib/lifecycle/delivery-policy',{'./settings':settings,'@/lib/crm/server/blocklist':{blocklistHash:()=> 'hashed'}});
  const user={id:'u',marketing_opt_out:false};
  const contact={id:'c',mece_user_id:'u',data:{consent_marketing:'Given',data_basis:'Consent'}};
  const ledger=[{created_at:'2026-12-13',record_id:'c',status:'given'}];
  const states={blocked:false,cases:[],recent:[],fail:'',sent:0};
  const db={from(table){
    let fields, head;
    const chain={select(s,o){fields=s;head=o?.head;return this;},maybeSingle(){return this;},then(resolve){
      const data=table==='crm_blocklist'?states.blocked:table==='crm_records'? (fields==='data->>status'?states.cases:contact) :
        table==='users'? user : table==='crm_consents'?ledger:table==='crm_outbox'?states.recent:null;
      resolve({data,count:head?states.sent:null,error:states.fail===table?'offline':null});
    }};
    for(const op of ['lt','ilike','eq','gte','in','is','order','limit','or'])chain[op]=function(){return this};
    return chain;
  }};
  const check=opts=>guard.marketingHold(db,'student@example.invalid',opts);
  assert.ok(await check());assert.ok(await check({test:true}));
  assert.equal(await guard.marketingHold(db,'preview@example.invalid',{test:true}),null);
  mode='off';assert.ok(await guard.marketingHold(db,'preview@example.invalid',{test:true}));
  mode='auto';assert.equal(await check(),null);
  ledger[0].notice_version='practice-v1';
  assert.ok(await check());
  settings.readLifecycleSettings=async()=>({mode,nudgesOn:true});
  assert.equal(await check({practiceReminder:true,userId:'u'}),null);
  delete ledger[0].notice_version;
  assert.ok(await guard.marketingHold(db,'user*@example.invalid'));
  ledger.push({...ledger[0],status:'withdrawn'});assert.ok(await check());ledger.pop();
  assert.ok(await check({recordId:'changed'}));assert.ok(await check({userId:'changed'}));
  assert.ok(await check({created:'invalid'}));
  assert.ok(guard.draftExpired('2026-11-14',Date.parse('2026-12-27')));
  for(const v of ['Pending','Withdrawn',undefined]){contact.data.consent_marketing=v;assert.ok(await check())}
  contact.data.consent_marketing='Given';
  for(const v of ['pending','withdrawn',undefined]){ledger[0].status=v;assert.ok(await check())}
  ledger[0].status='given';
  for(const table of ['crm_blocklist','crm_records','crm_consents','users','crm_settings','crm_outbox']){
    states.fail=table;assert.ok(await check(),table);
  }
  states.fail='';states.cases=[{status:'Escalated'}];assert.ok(await check());
  states.cases=[{status:'Closed'}];assert.equal(await check(),null);
  states.recent=[{}];assert.ok(await check());
  states.recent=[];states.sent=300;assert.ok(await check());
  states.sent=0;user.marketing_opt_out=true;assert.ok(await check());
  const upgrade=load('lib/lifecycle/upgrade',{'./settings':settings,'./delivery-policy':guard,
    '@/lib/supabase/service':{createServiceClient:()=>{throw Error('should not claim a draft in manual mode')}},
    '@/lib/email/send':{sendBulk:()=>{throw Error('mail attempted')}}});
  for(mode of ['manual','off']){
    const outcome=await upgrade.approveUpgradeDrafts(['00000000-0000-4000-8000-000000000001'],'admin');
    assert.equal(outcome.sent,0);assert.match(outcome.error,/disabled/);
  }
  const audits=[];
  const service=load('lib/crm/server/service',{'./db':{audit:async(_,row)=>audits.push(row)}});
  let admins=[],writes=0;
  const cases=[{id:'1',owner_id:null,status:'New'},{id:'2',owner_id:null,status:'Closed'},
    {id:'3',owner_id:'existing',status:'Escalated'},{id:'4',owner_id:null,status:'Escalated'}];
  const fake={from(name){
    if(name==='users')return {select(){return this},eq(){return this},limit:async()=>({data:admins})};
    assert.equal(name,'crm_records');
    let patch,rows=cases;
    return {update(body){patch=body;return this},eq(k,v){assert.deepEqual([k,v],['module','cases']);return this},
      is(k){rows=rows.filter(r=>r[k]==null);return this},in(k,set){assert.equal(k,'data->>status');rows=rows.filter(r=>set.includes(r.status));return this},
      select(){writes++;rows.forEach(row=>Object.assign(row,patch));return {data:rows}}};
  }};
  assert.equal(await service.routeOpenCases(fake),0);
  admins=[{id:'a'},{id:'b'}];assert.equal(await service.routeOpenCases(fake),0);assert.equal(writes,0);
  admins.pop();assert.equal(await service.routeOpenCases(fake),2);assert.equal(await service.routeOpenCases(fake),0);
  assert.deepEqual(cases.map(c=>c.owner_id),['a',null,'existing','a']);assert.equal(audits.length,2);
  const h=load('lib/crm/health');
  for(const state of ['down','degraded','cold','checking','idle']){
    assert.notEqual(h.rollup('live',state,'live'),'live');
    assert.notEqual(h.rollup('live','live',state),'live');
  }
  assert.equal(h.rollup('live','live','live'),'live');
  assert.equal(h.newsState(null),'degraded');
  assert.equal(h.newsState('2026-12-25',Date.parse('2026-12-27')),'degraded');
  const time=Date.parse('2026-12-27T19:00Z');
  assert.equal(h.dailyState({date:'2026-12-27',case:{},brief:{},guesstimate:{}},time),'degraded');
  assert.equal(h.dailyState({date:'2026-12-28',case:{},brief:{},guesstimate:{}},time),'live');
  const sla=load('lib/crm/sla');
  for(const status of ['Escalated','Open','Closed','Resolved']){
    const patch=sla.caseStamps({status:'New'},{status},new Date(),sla.DEFAULT_SLA);
    assert.equal(patch.first_response_at,undefined);assert.equal(patch.first_reply_sent_at,undefined);
  }
  console.log('PASS delivery, consent, test isolation, stale drafts, support, clocks and component failures');
}
safeguards().catch(e=>{console.error(e);process.exitCode=1});

function testMetrics(){
  const {billingMetrics,learningMetrics}=load('lib/crm/learning-metrics',{'@/lib/billing':load('lib/billing')});
  const now=Date.parse('2026-12-28T12:00:00Z'),day=86400000;
  const contacts=['a','b','c','d','d',null].map(uid=>({uid,cached:0}));
  const event=(user_id,days)=>({user_id,created_at:new Date(now-days*day).toISOString()});
  const result=learningMetrics(contacts,[event('a',10),event('a',3),event('c',5),event('b',11),event('b',10.9),event('d',11),event('excluded',19)],now);
  assert.deepEqual(result.summary,{people:3,unmatched:3,stale:3,started:3,one:1,multiDay:1,eligible:2,returned:1});
  const rows=['a','a','b','b','c','d','e'].map((id,i)=>({...event(id,100-i*30),paid_at:null,currency:'INR',status:'paid',tier:i===3?'pro':'lite',amount_paise:29900,razorpay_payment_id:'p'+i}));
  rows[4].created_at=event('c',60).created_at; rows[4].currency='USD';rows[4].amount_paise=700;
  rows[5].created_at=event('d',30).created_at;rows[5].status='refunded';
  const docs=rows.map(r=>({ref:r.razorpay_payment_id,status:r.status,currency:r.currency,value:r.amount_paise/100}));
  const x=billingMetrics([...rows,rows[0]],docs,new Map([['p0','monthly'],['p2','monthly']]),new Set(['a','b','c','d']),now);
  assert.equal(x.repeat,2);assert.equal(x.changed,1);assert.equal(x.unknown,1);
  assert.equal(x.eligible,2);assert.equal(x.renewed,1);assert.equal(x.duplicates,1);assert.equal(x.mismatches,0);
  assert.equal(x.money.find(m=>m.currency==='INR').paid,119600);
  assert.equal(x.money.find(m=>m.currency==='INR').refunded,29900);
  assert.equal(x.money.find(m=>m.currency==='USD').paid,700);
  assert.equal(billingMetrics(rows,[],new Map(),new Set(['c']),now).mismatches,1);
  const extra={...rows[0],tier:'addon',razorpay_payment_id:'extra'};
  const check=billingMetrics([rows[0],extra],[],new Map(),new Set(['a']),now);
  assert.equal(check.repeat,0);assert.equal(check.money[0].extraPaid,29900);
  assert.equal(check.money[0].paid,29900);assert.equal(check.money[0].orders,1);
  const q1={...rows[0],...event('a',105)}, q2={...rows[1],...event('a',14)};
  const quarter=billingMetrics([q1,q2],[],new Map([['p0','quarter']]),new Set(['a']),now);
  assert.equal(quarter.renewed,1);
  const before=billingMetrics([q1,q2],[],new Map([['p0','quarter']]),new Set(['a']),now-8*day);
  assert.equal(before.eligible,0);
  console.log('PASS distinct practice days, 168-hour maturity, duplicate identities, receipts, tier switches, refunds and currencies');
}
testMetrics();

async function suggestions() {
  const constants=load('lib/constants');
  const p=load('lib/practice/next-practice',{'@/lib/constants':constants});
  const data={id:'review',breakdown:{...constants.SCORE_DIMENSION_MAX,quantitative:9},answer_text:'private'};
  const c=p.nextPractice(Array(6).fill(data),'case');
  assert.equal(c.focus.skill,'quantitative');assert.equal(c.reviewed,5);
  assert.doesNotMatch(JSON.stringify(c),/private|breakdown|answer_text/);
  for(const row of [{...data,verdict:'off_topic'},{...data,verdict:'gibberish'},
    {...data,breakdown:{quantitative:9}},{...data,breakdown:{...data.breakdown,structure:NaN}},
    {...data,breakdown:{...data.breakdown,synthesis:9}},{...data,breakdown:{...data.breakdown,presence:11}}])
    assert.equal(p.nextPractice([row],'case').focus,null);
  const est={id:'estimate',rubric:'guesstimate',breakdown:{arithmetic:2,structure:4,segmentation:4,scoping:4,sanity:4}};
  assert.equal(p.nextPractice([est],'estimate').focus.skill,'arithmetic');
  assert.equal(p.nextPractice([{...est,scale:42}],'estimate').focus,null);
  assert.equal(p.pickExercise([{type:'growth',title:'A'},{type:'pricing',title:'B'}],'quantitative').title,'B');
  let user=null,reads=0;
  const db={auth:{getUser:async()=>({data:{user}})},from(table){
    reads++;assert.equal(table,'submissions');
    const filters={};
    return {select(fields){assert.doesNotMatch(fields,/answer|transcript|\*/);return this},
      eq(k,v){filters[k]=v;return this},order(){return this},or(){return this},limit(n){
        assert.equal(n,5);assert.deepEqual(filters,{user_id:'mine',ranked:true});return {data:[data]};
      }};
  }};
  const action=load('app/(app)/practice/suggest',{'@/lib/practice/next-practice':p,'@/lib/supabase/server':{createClient:()=>db}});
  await assert.rejects(action.suggestPractice('case'));
  user={id:'guest',is_anonymous:true};await assert.rejects(action.suggestPractice('estimate'));
  user={id:'mine'};await assert.rejects(action.suggestPractice('invalid'));assert.equal(reads,0);
  assert.equal((await action.suggestPractice('case')).focus.skill,'quantitative');
  console.log('PASS signed-in owner filter, scored reviews only, weak evidence, ties, legacy scales and suggestion choices');
}
suggestions().catch(e=>{console.error(e);process.exitCode=1});

function journeys(){
  const {journeyPreview}=load('lib/crm/journeys');
  const now=Date.parse('2026-12-28T12:00:00Z'),ago=d=>new Date(now-86400000*d).toISOString();
  const ids=['a','b','c','d','e','f','g','h','i','j'];
  const users=new Map(ids.map(uid=>[uid,{id:'contact-'+uid,consent:'Given',basis:'Consent',optOut:'false'}]));
  const history=new Map([['a',[+new Date(ago(17))]],['b',[+new Date(ago(2))]],['c',[+new Date(ago(4)),+new Date(ago(1))]],['f',[+new Date(ago(20))]]]);
  const signals={members:ids.map(id=>({id,created_at:ago('deij'.includes(id)?1.5:22),marketing_opt_out:id==='d',
    subscription_tier:'agh'.includes(id)?'lite':'free',subscription_started_at:ago(2),subscription_expires_at:ago(id==='g'?1:id==='h'?-13:-2)})),
    active:[{user_id:'c',created_at:ago(3)},{user_id:'f',created_at:ago(2)}],recent:[{record_id:'contact-e'}],
    cases:[{contact:'contact-a',status:'Escalated'},{uid:'c',status:'Closed'}],
    permissions:ids.filter(id=>id!=='i').map(id=>({record_id:'contact-'+id,created_at:ago(2),status:'given'}))};
  signals.permissions.push({record_id:'contact-j',created_at:ago(1),status:'withdrawn'});
  const x=journeyPreview({users,history},signals,now);
  assert.deepEqual(x.rows.map(r=>r.matched),[1,1,1,4,1,0,1]);
  assert.deepEqual(x.held,{support:1,optOut:1,consent:2,cooldown:1});
  assert.equal(x.overlap,2);assert.equal(x.unmatched,1);assert.equal(x.unassigned,1);
  assert.equal(JSON.stringify(x).includes('contact-'),false);
  assert.deepEqual(x,journeyPreview({users:new Map([...users].reverse()),history},signals,now));
  assert.ok(x.rows.every(r=>r.control10<=r.control20 && r.control20<=r.matched-r.held));
  console.log('PASS journey priority, expiry, support, consent, cooldown, repeat visits and deterministic comparison groups');
}
journeys();

function campusChecks(){
  const {recordedCosts,campusMetrics}=load('lib/crm/partnerships');
  const now=Date.parse('2026-12-28T12:00:00Z'),day=86400000;
  const users=new Map(['a','b','c','d','e','f'].map(id=>[id,{account:'u',cost:id==='b'?null:'1'}]));
  const history=new Map(['a','b','c'].map(id=>[id,[now-day,now]]));
  history.set('d',[now-31*day]);
  const schools=[{id:'u',owner_id:null}];
  const stats=campusMetrics({users,history},schools,[],now);
  assert.equal(stats.active,3);assert.equal(stats.explore,1);assert.equal(stats.won,0);
  const open=campusMetrics({users,history},schools,[{account:'u',stage:'demo_pilot'}],now);
  assert.equal(open.pilots,1);assert.equal(open.open,1);assert.equal(open.followUp,1);assert.equal(open.explore,0);
  const rows=[...users.keys()].map(id=>({user_id:id,amount_paise:50000,currency:'INR',status:'paid',created_at:new Date(now).toISOString(),razorpay_payment_id:id}));
  rows[2].currency='USD';rows[3].razorpay_payment_id='e';
  rows.push({...rows[5],status:'refunded',razorpay_payment_id:'refund'});
  const cost=recordedCosts(users,rows,{feePct:.02,usdInr:80},now);
  assert.equal(cost.n,1);assert.equal(cost.excluded,5);assert.equal(cost.remaining,410);
  console.log('PASS campus activity vs deals, rollbacks, duplicate receipts, missing costs and currency isolation');
}
campusChecks();

async function reports(){
  const fixtures={
    'crm_records.contacts':[{id:'contact-secret',uid:'student-secret',account:'campus-secret',cached:'1',optOut:'false'}],
    submissions:[{user_id:'student-secret',created_at:'2024-12-01'}],
    'crm_records.accounts':[{id:'campus-secret',owner_id:null}],
    users:[{id:'student-secret',subscription_tier:'free',created_at:'2024-12-01'}]
  };
  let calls=0,partial='';
  const db={from(table){
    assert.ok(['crm_records','submissions','payments','coupon_redemptions','crm_sync_runs','deck_purchases','skeleton_access','realtime_purchases','attempts','users','crm_consents','crm_outbox'].includes(table));
    const q={table,select(fields){assert.doesNotMatch(fields,/answer_text|feedback_json|session_state|to_email|subject|full_name|\*/);return this},
      eq(k,v){if(k==='module')this.table+='.'+v;return this}};
    for(const k of ['not','is','order','gte','limit','in'])q[k]=function(){return this};
    return q;
  }};
  const metrics=load('lib/crm/learning-metrics',{'@/lib/billing':load('lib/billing')});
  const source=load('lib/crm/server/learning-data',{
    './svc':{createServiceClient(){calls++;return db}},
    './db':{fetchAll:async build=>{
      const key=build().table,rows=fixtures[key]||[];
      return {total:rows.length,rows,truncated:key===partial};
    }},
    '../learning-metrics':metrics,'../journeys':load('lib/crm/journeys'),'../partnerships':load('lib/crm/partnerships')
  });
  const settings={feePct:0.02,usdInr:84};
  assert.equal(await source.learningData({superAdmin:false},settings),null);assert.equal(calls,0);
  const read=()=>source.learningData({superAdmin:true},settings);
  const result=await read();
  assert.equal(result.practice.started,1);assert.equal(result.campus.linked,1);
  assert.doesNotMatch(JSON.stringify(result),/student-secret|contact-secret|campus-secret/);
  partial='attempts';const incomplete=await read();assert.equal(incomplete.journeys,null);assert.equal(incomplete.practice.started,1);
  partial='submissions';await assert.rejects(read(),/Incomplete read/);
  console.log('PASS administrator-only report, aggregate payload and partial-read isolation');
}
reports().catch(e=>{console.error(e);process.exitCode=1});
