// Run with node scripts/test-usd-checkout.cjs after npm ci. All I/O boundaries
// are doubles. No network requests, real credentials, orders or database writes.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const {createHmac} = require('node:crypto');
const root = path.resolve(__dirname, '..');
const env = {
  NEXT_PUBLIC_INTL_MARKET: 'on', RAZORPAY_KEY_ID:'rzp_test_local', RAZORPAY_KEY_SECRET:'fixture',
  SUPABASE_SERVICE_ROLE_KEY:'fixture', RAZORPAY_WEBHOOK_SECRET:'hook',
};
let current, market, sent, payment, received, providerOverride, writes = [], tests = 0;
const hmac = (s,k='fixture') => createHmac('sha256', k).update(s).digest('hex');
const db = {
  auth:{getUser:async()=>({data:{user:current}})},
  rpc(name,params){
    assert.equal(name,'mece_reserve_friend_order');
    assert.equal(params.p_user_id,current.id);
    assert.ok(params.p_plan.startsWith('USD/') || params.p_plan.startsWith('INR/'));
    assert.ok(params.p_amount>=100);
    return {maybeSingle:async()=>({data:current.offer ? {claim:'opaque',existing_order:current.reserved} : null})};
  },
  from(table){
    let change;
    const q={
      select(){return q},eq(){return q},gte(){return q},in(){return {count:0}},
      maybeSingle(){return {data:table==='users'?{market,is_guest:false}:null}},
      is(){return q},
      single(){return {data:table==='mece_friend_orders'?change:{is_admin:current.is_admin}}},
      update(value){change=value;writes.push([table,value]);return q},
      insert(value){writes.push([table,value]);return {error:null}},
      then(resolve){resolve({data:change?[{id:current.id}]:null,error:null})},
    };return q;
  }
};
class Gateway {
  orders = {
    create: async options => {
      sent = options;
      if(providerOverride === 'fail') throw Error('mock refusal');
      return received = {id:'order_local',...options,...providerOverride};
    },
    fetch: async()=>received
  };
  payments = {fetch:async()=>payment,refund:async()=>{throw Error('unexpected refund')}};
}
const mocks = {
  'next/server':{NextResponse:{json:(body,opts)=>Response.json(body,opts)}},
  'razorpay':Gateway,
  '@/lib/supabase/server':{createClient:()=>db},
  '@/lib/supabase/service':{createServiceClient:()=>db},
  '@/lib/admin-preview':{adminPreviewMarket:()=>null},
  '@/lib/telegram':{notifyAdmin:async()=>{}},
  '@/lib/email/send':{sendUpgradeReceipt:async()=>({sent:true})},
  '@/lib/legal/issue-invoice':{issueInvoiceForPayment:async()=>({issued:true,document:{}})},
  '@/lib/coupons':{normalizeCode:v=>v||''},
  '@/lib/deck-access':{DECK_VAULT_PRICE_INR:499,DECK_SINGLE_PRICE_INR:99},
  '@/lib/realtime-packs':{},
};
const cache = new Map();
function local(id, parent=root){
  if(Object.hasOwn(mocks,id)) return mocks[id];
  if(['crypto','node:crypto'].includes(id))return require(id);
  assert.ok(id.startsWith('@/') || id.startsWith('./'), 'Unmocked import '+id);
  const file=path.resolve(id.startsWith('@/')?root:parent,id.replace(/^@\//,''))+'.ts';
  if(cache.has(file))return cache.get(file);
  const exp={};cache.set(file,exp);
  const js=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true,
  }}).outputText;
  new Function('require','exports','process','fetch',js)(k=>local(k,path.dirname(file)),exp,{env},()=>{throw Error('Unexpected network')});
  return exp;
}
const intl=local('@/lib/intl-checkout'),{isReturnDestination}=local('@/lib/after-onboarding');
const route = name=>local('@/app/api/razorpay/'+name+'/route').POST;
const create=route('order'),verify=route('verify'),hook=route('webhook'),demo=route('usd-demo');
let serial=0;
function reset(m='IN',admin=false){
  current={id:'buyer'+(++serial),is_admin:admin};market=m;sent=payment=received=providerOverride=undefined;writes=[];
}
async function post(to,body,status=200){
  const raw=JSON.stringify(body);
  const res=await to(new Request('https://example.test/api',{method:'POST',body:raw,headers:{
    'content-type':'application/json',origin:'https://example.test','x-razorpay-signature':hmac(raw,'hook'),
  }}));
  const data=await res.json();assert.equal(res.status,status,JSON.stringify(data));tests++;return data;
}
const captured=()=>({id:'pay_local',order_id:'order_local',currency:received.currency,amount:received.amount,status:'captured',international:true});
const callback={razorpay_order_id:'order_local',razorpay_payment_id:'pay_local',razorpay_signature:hmac('order_local|pay_local')};
const event=()=>({event:'order.paid',payload:{order:{entity:received},payment:{entity:payment}}});
const grants=()=>writes.filter(([t,r])=>t==='users'&&r.subscription_tier);
async function run(){
  for (const [m,c,amounts] of [['IN','INR',[23920,59920,47920,119920]],['US','USD',[2320,5520,3920,9520]]]) {
    for (const tier of ['lite','pro']) for(const period of ['monthly','quarter']){
      reset(m); current.offer=true;
      const order=await post(create,{tier,period,friendOffer:true,amount:1});
      const amount=amounts.shift();
      assert.equal(order.amount,amount);assert.equal(order.currency,c);
      assert.equal(sent.notes.friend_offer,'first_plan_20_v1');
      if(c==='USD'){
        const selection={tier,period,currency:c};
        assert.ok(intl.matchesPlan(order,selection,true));
        assert.ok(!intl.matchesPlan(order,selection,false));
      }
      payment={...captured(),international:m==='US'};received.status='paid';
      if(period==='monthly')assert.ok((await post(verify,{...callback,tier})).success);
      else assert.ok((await post(hook,event())).ok);
      assert.equal(grants()[0][1].subscription_tier,tier);
      assert.equal(writes.find(([,v])=>v.status==='paid')[1].amount_paise,amount);
    }
    reset(m);await post(create,{tier:'lite',friendOffer:true},409);assert.equal(sent,undefined);
    reset(m);current.offer=true;current.reserved='order_pending123';
    assert.equal((await post(create,{tier:'lite',friendOffer:true})).id,'order_pending123');assert.equal(sent,undefined);
    reset(m);await post(create,{tier:'lite',friendOffer:true,coupon:'NO_STACK'},400);assert.equal(sent,undefined);
  }
  reset('US');current.offer=true;await post(create,{tier:'lite',friendOffer:true});
  received.notes.friend_offer='spoofed';payment=captured();received.status='paid';
  await post(verify,{...callback,tier:'lite'},400);
  assert.equal((await post(hook,event())).ok,false);assert.equal(grants().length,0);
  reset('US');await post(create,{tier:'lite',friendOffer:true,internationalCurrency:'EUR'},400);
  reset('IN');await post(create,{product:'vault',friendOffer:true},400);

  for(const currency of ['USD','EUR'])for(const tier of ['lite','pro'])for(const period of ['monthly','quarter']){
    const s={currency,tier,period},amount=(tier==='lite'?[2900,6900]:[4900,11900])[period==='monthly'?0:1];
    const next=new URL(intl.signupForPlan(s),'https://example.test').searchParams.get('next');
    assert.equal(next,'/upgrade/intl/'+currency+'/'+tier+'/'+period);
    assert.ok(isReturnDestination(next));
    for(const country of ['IN','US','EU']){
      reset(country);
      const order=await post(create,{tier,period,internationalCurrency:currency,amount:1,currency:'INR'});
      assert.ok(intl.matchesPlan(order,s));assert.equal(sent.amount,amount);assert.equal(sent.currency,currency);
      assert.equal(sent.notes.account_market,country);assert.equal(sent.notes.user_id,current.id);
      assert.equal(grants().length,0);assert.equal(intl.matchesPlan({...order,currency:'INR'},s),false);
      payment=captured();received.status='paid';
      assert.ok((await post(verify,{...callback,tier,period:'annual'})).success);
      assert.equal(grants()[0][1].subscription_tier,tier);
      assert.equal(writes.find(([,v])=>v.status==='paid')[1].currency,currency);
    }
  }
  for (const bad of ['//evil','/upgrade/intl/INR/lite/monthly','/upgrade/intl/USD/free/quarter','/upgrade/intl/USD/pro/quarter?next=//evil','/upgrade/intl/USD/pro/annual']) assert.equal(isReturnDestination(bad),false);
  assert.ok(isReturnDestination('/upgrade')&&isReturnDestination('/results/id'));
  assert.equal(intl.checkoutCurrency('INR','USD',false,null),null);
  for(const [m,c,a] of [['IN','INR',29900],['US','USD',2900],['EU','USD',2900]]){
    reset(m);await post(create,{tier:'lite',currency:'INR'});assert.equal(sent.currency,c);assert.equal(sent.amount,a);
  }
  for(const extra of [{internationalCurrency:'INR'},{internationalCurrency:'GBP'},{internationalCurrency:null},{internationalCurrency:'USD',coupon:'X'},{product:'usd_demo'},{product:'deck',internationalCurrency:'USD'}]){
    reset('US');await post(create,{tier:'pro',...extra},400);assert.equal(sent,undefined);
  }
  reset();current.is_anonymous=true;await post(create,{tier:'pro'},403);
  reset();providerOverride={currency:'INR'};await post(create,{tier:'pro',internationalCurrency:'USD'},502);
  reset();providerOverride='fail';await post(create,{tier:'pro',internationalCurrency:'USD'},503);assert.equal(sent.currency,'USD');
  reset();await post(create,{tier:'pro',internationalCurrency:'USD'});payment=captured();received.status='paid';
  await post(verify,{...callback,tier:'lite'},400);
  const owner=current.id;current.id='other';await post(verify,{...callback,tier:'pro'},403);current.id=owner;
  for(const bad of [{status:'authorized'},{currency:'INR'},{currency:undefined},{amount:100},{order_id:'order_other'}]){
    payment={...captured(),...bad};await post(verify,{...callback,tier:'pro'},400);
    assert.equal((await post(hook,event())).ok,false);assert.equal(grants().length,0);
  }
  payment=captured();await post(hook,event());assert.equal(grants()[0][1].subscription_tier,'pro');
  const start={action:'create',mode:'test',confirm:true};
  reset();await post(demo,start,403);current.is_anonymous=true;await post(demo,start,401);
  reset('IN',true);await post(demo,{...start,amount:1},400);await post(demo,{...start,mode:'live'},409);
  const d=await post(demo,start);assert.equal(d.amount,100);assert.equal(d.currency,'USD');assert.equal(sent.notes.tier,undefined);
  await post(demo,start,429);
  received.status='paid';payment=captured();
  const check={action:'verify',mode:'test',orderId:d.id,proof:d.proof,paymentId:payment.id,signature:callback.razorpay_signature};
  await post(demo,{...check,signature:'0'.repeat(64)},400);await post(demo,{...check,proof:'0'.repeat(64)},400);
  for(const bad of [{status:'authorized'},{amount_refunded:100},{amount:99},{currency:'INR'},{order_id:'order_other'}]){
    payment={...captured(),...bad};await post(demo,check,409);
  }
  payment=captured();assert.ok((await post(demo,check)).verified);
  await post(verify,{...callback,tier:'pro'},403);assert.ok((await post(hook,event())).demo);
  assert.deepEqual(writes,[]);
  env.VERCEL_ENV='production';await post(demo,start,503);
  console.log('PASS: '+tests+' route responses plus pricing, redirects, signing, capture and entitlement assertions');
}
run().catch(e=>{console.error(e);process.exitCode=1});
