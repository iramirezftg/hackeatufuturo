import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createHmac} from 'node:crypto';
import {makeWorker} from '../server/commercial/worker.js';
const origin='https://staging.example.test',ref='abcdefghijklmnopqrst';
const env={COMMERCIAL_ENABLED:'true',COMMERCIAL_TEST_EMAILS:'qa-a@example.test,qa-b@example.test',CHECKOUT_MODE:'test',COMMERCIAL_ORIGIN:origin,COMMERCIAL_SUPABASE_PROJECT_REF:ref,COMMERCIAL_SUPABASE_URL:`https://${ref}.supabase.co`,COMMERCIAL_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fake',COMMERCIAL_SUPABASE_SECRET_KEY:'sb_secret_fake',STRIPE_SECRET_KEY:'sk_test_fake',STRIPE_WEBHOOK_SECRET:'whsec_fake'};
const A='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',B='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';const NOW=Date.now();
const req=(path,{method='GET',token='aaa.aaa.aaa',body,headers={}}={})=>new Request(origin+'/api/commercial/'+path,{method,headers:{authorization:'Bearer '+token,origin,'content-type':'application/json',...headers},...(body!==undefined?{body:typeof body==='string'?body:JSON.stringify(body)}:{})});
const resp=async r=>[r.status,await r.json()];
const sign=raw=>`t=${Math.floor(NOW/1000)},v1=${createHmac('sha256',env.STRIPE_WEBHOOK_SECRET).update(Math.floor(NOW/1000)+'.'+raw).digest('hex')}`;
let state='open',refund=0,disputed=false,failProvider=false,wrongAmount=false,orderId, calls=0;
const db=new PGlite();
await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY);INSERT INTO auth.users VALUES ('${A}'),('${B}');`);
await db.exec(await readFile(new URL('../db/commercial/001_commercial.sql',import.meta.url),'utf8'));
const js=Response.json;
const session=()=>({id:'cs_test_123',livemode:false,mode:'payment',amount_total:wrongAmount?1:29900,currency:'mxn',client_reference_id:orderId,metadata:{htf_order:orderId},status:state,url:origin.replace('staging.example.test','checkout.stripe.com')+'/c/pay/test',payment_status:state==='complete'?'paid':'unpaid',payment_intent:state==='complete'?'pi_test':null});
const fetchImpl=async(url,opts)=>{
 const u=new URL(url),h=opts.headers;
 if(u.pathname==='/auth/v1/user'){
  const uid=h.Authorization==='Bearer aaa.aaa.aaa'?A:h.Authorization==='Bearer bbb.bbb.bbb'?B:null;
  if(h.Authorization==='Bearer bad.bad.bad')return js({id:A,email_confirmed_at:null,app_metadata:{providers:['google']}});
  return uid?js({id:uid,email:uid===A?'qa-a@example.test':'qa-b@example.test',email_confirmed_at:'2026-01-01',app_metadata:{providers:['google']}}):new Response('',{status:401});
 }
 if(u.hostname==='api.stripe.com'){
  if(failProvider)return new Response('',{status:500});
  if(u.pathname==='/v1/checkout/sessions'&&opts.method==='POST'){calls++;const p=new URLSearchParams(opts.body);assert.equal(p.get('line_items[0][price_data][unit_amount]'),'29900');assert.equal(p.get('line_items[0][price_data][currency]'),'mxn');orderId=p.get('client_reference_id');assert.equal(h['Idempotency-Key'],'htf-'+orderId);return js(session());}
  if(u.pathname==='/v1/checkout/sessions/cs_test_123')return js(session());
  if(u.pathname==='/v1/payment_intents/pi_test')return js({id:'pi_test',livemode:false,metadata:{htf_order:orderId},currency:'mxn',amount_received:29900,status:'succeeded',latest_charge:{payment_intent:'pi_test',amount:29900,currency:'mxn',paid:true,amount_refunded:refund,disputed}});
 }
 assert.equal(h.apikey,env.COMMERCIAL_SUPABASE_SECRET_KEY);
 const table=u.pathname.split('/').at(-1),body=opts.body?JSON.parse(opts.body):null;
 if(u.pathname.includes('/rpc/')){
  assert.ok(['commercial_begin_order','commercial_set_session','commercial_apply_payment','commercial_save_progress'].includes(table));
  const keys=Object.keys(body);const r=await db.query(`SELECT public.${table}(${keys.map((k,i)=>`${k} => $${i+1}`).join(',')}) AS value`,keys.map(k=>body[k]));return js(r.rows[0].value);
 }
 if(table==='commercial_members'&&opts.method==='POST'){
  await db.query(`INSERT INTO public.commercial_members (user_id,terms_version,adult_confirmed,accepted_at) VALUES ($1,$2,$3,$4) ON CONFLICT(user_id) DO UPDATE SET terms_version=excluded.terms_version,adult_confirmed=excluded.adult_confirmed,accepted_at=excluded.accepted_at`,[body.user_id,body.terms_version,body.adult_confirmed,body.accepted_at]);return js([body]);
 }
 assert.ok(['commercial_members','commercial_orders','commercial_progress'].includes(table));
 let sql=`SELECT * FROM public.${table} WHERE true`,params=[];
 for(const field of ['user_id','order_id','mode'])if(u.searchParams.has(field)){params.push(u.searchParams.get(field).slice(3));sql+=` AND ${field}=$${params.length}`;}
 if(u.searchParams.has('state'))sql+=` AND state IN ('pending','paid','revoked')`;
 return js((await db.query(sql,params)).rows);
};
const worker=makeWorker(fetchImpl,()=>NOW),run=(r,e=env)=>worker.fetch(r,e);
const accept=(token='aaa.aaa.aaa')=>req('account',{method:'POST',token,body:{adult:true,accepted:true,terms:'2027-01-v1'}});
const post=(path,body,token='aaa.aaa.aaa')=>req(path,{method:'POST',token,body});
function hook(type,obj,live=false){const raw=JSON.stringify({id:'evt_test',type,livemode:live,data:{object:obj}});return req('webhook',{method:'POST',body:raw,headers:{'stripe-signature':sign(raw)}});}
test('commercial staging contract + actual database',async t=>{
 await t.test('disabled by default, production hard-block, existing private data rejected, no keys',async()=>{
  assert.deepEqual(await resp(await run(req('config'),{...env,COMMERCIAL_ENABLED:'false'})),[200,{enabled:false}]);
  assert.deepEqual(await resp(await run(req('config'),{...env,CHECKOUT_MODE:'live',STRIPE_SECRET_KEY:'sk_live_fake',COMMERCIAL_LIVE_APPROVED:'true'})),[200,{enabled:false}]);
  assert.deepEqual(await resp(await run(req('config'),{...env,COMMERCIAL_SUPABASE_PROJECT_REF:'lezogdclqfolggqtqwqe',COMMERCIAL_SUPABASE_URL:'https://lezogdclqfolggqtqwqe.supabase.co'})),[200,{enabled:false}]);
  const [status,c]=await resp(await run(req('config')));assert.equal(status,200);assert.equal(c.price,29900);assert.equal(c.mode,'test');assert.ok(!JSON.stringify(c).includes('sb_secret'));assert.ok(!JSON.stringify(c).includes('sk_test'));
 });
 await t.test('unauthenticated, unverified, invalid origin and missing adult consent',async()=>{
  assert.equal((await run(req('account',{token:'no'}))).status,401);assert.equal((await run(req('account',{token:'bad.bad.bad'}))).status,401);
  assert.equal((await run(req('account',{method:'POST',headers:{origin:'https://other.test'},body:{}}))).status,403);
  assert.equal((await run(post('account',{adult:false,accepted:true,terms:'2027-01-v1'}))).status,400);
  assert.equal((await run(post('checkout',{}))).status,403);
 });
 await t.test('registration independent, no paid content or progress before payment',async()=>{
  assert.equal((await run(accept())).status,200);assert.equal((await run(accept('bbb.bbb.bbb'))).status,200);
  const [,a]=await resp(await run(req('account')));assert.equal(a.enrolled,true);assert.equal(a.paid,false);assert.equal(a.curriculum,undefined);
  assert.equal((await run(post('progress',{lessonId:'cv-1',completed:true}))).status,403);
  await db.exec('SET ROLE authenticated');await assert.rejects(db.query('SELECT * FROM public.commercial_orders'));await assert.rejects(db.query(`SELECT public.commercial_begin_order('${A}','test','2027-01-v1')`));await db.exec('RESET ROLE');
 });
 await t.test('one pending order per user, amount from server, checkout reuse',async()=>{
  const [s,a]=await resp(await run(post('checkout',{amount:1,user_id:B})));assert.equal(s,200);assert.match(a.url,/checkout\.stripe\.com/);
  assert.equal((await run(post('checkout',{}))).status,200);assert.equal(calls,1);
  assert.equal((await db.query('SELECT count(*)::int AS count FROM public.commercial_orders')).rows[0].count,1);
  assert.equal((await run(post('progress',{lessonId:'cv-1',completed:true}))).status,403);
 });
 await t.test('webhook bad signature, stale timestamp and wrong mode cannot unlock',async()=>{
  const raw=JSON.stringify({type:'checkout.session.completed',livemode:false,data:{object:session()}});
  assert.equal((await run(req('webhook',{method:'POST',body:raw,headers:{'stripe-signature':'t=1000000000,v1='+'0'.repeat(64)}}))).status,400);
  assert.equal((await run(hook('checkout.session.completed',session(),true))).status,503);
  assert.equal((await run(hook('checkout.session.completed',session()))).status,503);assert.equal((await resp(await run(req('account'))))[1].paid,false);
 });
 await t.test('provider error or wrong amount fail closed; valid signed settlement unlocks once',async()=>{
  state='complete';failProvider=true;assert.equal((await run(hook('checkout.session.completed',session()))).status,503);failProvider=false;
  wrongAmount=true;assert.equal((await run(hook('checkout.session.completed',session()))).status,503);wrongAmount=false;
  assert.equal((await run(hook('checkout.session.completed',session()))).status,200);assert.equal((await run(hook('checkout.session.completed',session()))).status,200);
  const [,a]=await resp(await run(req('account')));assert.ok(a.paid);assert.equal(a.curriculum.flatMap(r=>r.lessons).length,9);
  const [,b]=await resp(await run(req('account',{token:'bbb.bbb.bbb'})));assert.equal(b.paid,false);assert.equal(b.curriculum,undefined);assert.equal((await run(post('checkout',{}))).status,409);
 });
 await t.test('paid user saves own progress only, unknown exercise refused',async()=>{
  assert.equal((await run(post('progress',{lessonId:'bogus',completed:true}))).status,400);
  assert.equal((await run(post('progress',{lessonId:'cv-1',completed:true,user_id:B}))).status,200);
  assert.deepEqual((await resp(await run(req('account'))))[1].progress.map(p=>[p.lesson_id,p.completed]),[['cv-1',true]]);
  assert.equal((await run(post('progress',{lessonId:'cv-1',completed:true},'bbb.bbb.bbb'))).status,403);
 });
 await t.test('refund revokes permanently, replay cannot reinstate',async()=>{
  refund=29900;assert.equal((await run(hook('charge.refunded',{payment_intent:'pi_test'}))).status,200);refund=0;
  assert.equal((await run(hook('checkout.session.completed',session()))).status,200);
  const [,a]=await resp(await run(req('account')));assert.equal(a.state,'revoked');assert.equal(a.paid,false);assert.equal(a.curriculum,undefined);assert.equal((await run(post('progress',{lessonId:'cv-1',completed:false}))).status,403);
 });
});
test.after(async()=>db.close());
