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
