import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { makeCoachHandler, digest, getCoachConfig } from '../server/coach/handler.js';
import { getQuotaConfig, makeQuotaReservation } from '../server/coach/database.js';
import { createGemini } from '../server/coach/provider.js';

const token='x'.repeat(43);
const config={ COACH_ENABLED:'true', COACH_INVITE_HASHES:digest(token),
  COACH_SUPABASE_PROJECT_REF:'abcdefghijklmnopqrst', COACH_SUPABASE_URL:'https://abcdefghijklmnopqrst.supabase.co', COACH_SUPABASE_SECRET_KEY:'sb_secret_fixture_only', GEMINI_API_KEY:'test-only', GEMINI_MODEL:'gemini-test-model' };
const scenario={role:'qa',level:'junior',goal:'interview',consent:true};
async function listen(server){
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return 'http://127.0.0.1:'+server.address().port;
}
async function close(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
const sql=await readFile(new URL('../db/coach/001_quota.sql',import.meta.url),'utf8');
const success={candidates:[{finishReason:'STOP',content:{parts:[{text:'Practica una prueba Playwright con datos de ejemplo.'}]}}]};
const pg=new PGlite();
await pg.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;');
await pg.exec(sql);
await pg.exec(await readFile(new URL('../db/coach/002_quota_rpc.sql',import.meta.url),'utf8'));
let mode='ok', upstreamCalls=0, last;
const mock=createServer(async(req,res)=>{
  upstreamCalls++;
  const body=JSON.parse(await new Promise(resolve=>{let s='';req.on('data',d=>s+=d);req.on('end',()=>resolve(s));}));
  last={url:req.url,headers:req.headers,body};
  if(mode==='timeout'){await new Promise(r=>setTimeout(r,320));}
  if(mode==='429'){res.writeHead(429);return res.end('quota');}
  if(mode==='500'){res.writeHead(500);return res.end('error with sensitive details');}
  if(mode==='403'){res.writeHead(403);return res.end('private auth detail');}
  if(mode==='bad-json'){return res.end('<html>');}
  if(mode==='block'){return res.end(JSON.stringify({promptFeedback:{blockReason:'SAFETY'}}));}
  if(mode==='empty'){return res.end(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{thought:true,text:'not answer'}]}}]}));}
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify(success));
});
const mockUrl=await listen(mock);
const original=await pg.query("SELECT count(*) AS n FROM coach_global_day");
assert.equal(Number(original.rows[0].n),0);
let failDb=false;
const reserve=async hash=>{
  if(failDb)throw new Error('private DB error');
  return (await pg.query('SELECT coach_reserve($1::text) AS allowed',[hash])).rows[0].allowed;
};
const env={...config};
const handler=makeCoachHandler({env,reserve,generate:createGemini({apiKey:config.GEMINI_API_KEY,model:config.GEMINI_MODEL,baseUrl:mockUrl,timeoutMs:160})});
const server=createServer(async(req,res)=>{
  const chunks=[];
  for await(const c of req)chunks.push(c);
  const request=new Request('http://127.0.0.1'+req.url,{method:req.method,headers:req.headers, ...(['GET','HEAD'].includes(req.method)?{}:{body:Buffer.concat(chunks)})});
  const r=await handler(request);
  res.writeHead(r.status,Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
});
const base=await listen(server);
function call(body=scenario,code=token,extra={}){
  const headers={'Content-Type':'application/json',...(code?{Authorization:'Bearer '+code}:{}),...extra.headers};
  return fetch(base+'/api/coach',{method:'POST',body:typeof body==='string'?body:JSON.stringify(body),...extra,headers});
}
async function clear(){
  await pg.exec('TRUNCATE coach_global_day, coach_global_month, coach_invite_day');
  mode='ok'; failDb=false; env.COACH_ENABLED='true'; upstreamCalls=0;
}
test('API requests over real local HTTP and Postgres engine',async t=>{
  await t.test('disabled config closed and status contains no secrets', async()=>{
    env.COACH_ENABLED='false';
    const r=await fetch(base+'/api/coach');
    assert.equal(r.headers.get('cache-control'),'no-store');
    assert.deepEqual(await r.json(),{enabled:false});
    assert.equal((await call()).status,503);
    assert.equal(upstreamCalls,0);
    await clear();
    assert.deepEqual(await (await fetch(base+'/api/coach')).json(),{enabled:true});
    assert.equal(getCoachConfig({...config,GEMINI_MODEL:'https://evil.example'}).enabled,false);
    assert.equal(getCoachConfig({...config,COACH_INVITE_HASHES:'bad'}).enabled,false);
    assert.equal(getCoachConfig({...config,COACH_SUPABASE_URL:''}).enabled,false);
    assert.equal(getCoachConfig({...config,GEMINI_API_KEY:''}).enabled,false);
    assert.equal(getCoachConfig({...config,COACH_SUPABASE_SECRET_KEY:'sb_publishable_fake'}).enabled,false);
    assert.equal(getCoachConfig({...config,VERCEL_ENV:'production',VERCEL_GIT_COMMIT_REF:'feat/coach-private-pilot'}).enabled,false);
    assert.equal(getCoachConfig({...config,VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'main'}).enabled,false);
    assert.equal(getCoachConfig({...config,VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'feat/coach-private-pilot'}).enabled,true);
  });
  await t.test('401 missing, incorrect and malformed invite do not reserve',async()=>{
    for(const code of ['', 'y'.repeat(43), 'xyz'])assert.equal((await call(scenario,code)).status,401);
    assert.equal(upstreamCalls,0);
    assert.equal(Number((await pg.query('SELECT count(*) AS n FROM coach_global_day')).rows[0].n),0);
  });
  await t.test('405 wrong method; 415 non JSON; 400 invalid and extra data, 413 oversized',async()=>{
    assert.equal((await fetch(base+'/api/coach',{method:'PUT'})).status,405);
    assert.equal((await call(scenario,token,{headers:{'Content-Type':'text/plain'}})).status,415);
    const cases=['{"oops',null,[],{...scenario,role:'__proto__'},{...scenario,level:'invalid'},{...scenario,goal:'invalid'},{...scenario,consent:false},{...scenario,cv:'personal data'},{...scenario,goal:{}}];
    for(const data of cases)assert.equal((await call(data)).status,400);
    assert.equal((await call('x'.repeat(2049))).status,413);
    assert.equal(upstreamCalls,0);
  });
  await t.test('real route generates from provider mock; outbound request fixed and bounded',async()=>{
    const r=await call();
    assert.equal(r.status,200);
    assert.deepEqual(await r.json(),{response:success.candidates[0].content.parts[0].text,source:'ai'});
    assert.equal(last.url,'/v1beta/models/gemini-test-model:generateContent');
    assert.equal(last.headers['x-goog-api-key'],'test-only');
    assert.equal(last.body.contents[0].role,'user');
    assert.match(last.body.contents[0].parts[0].text,/QA Automation/);
    assert.doesNotMatch(JSON.stringify(last.body),new RegExp(token));
    assert.equal(last.body.generationConfig.maxOutputTokens,650);
    assert.equal(last.body.tools,undefined);
    assert.equal((await pg.query('SELECT used FROM coach_global_day')).rows[0].used,1);
  });
  await t.test('POSTGRES quota works without process-local state, concurrent calls capped at 5',async()=>{
    await clear();
    const results=await Promise.all(Array.from({length:12},()=>call()));
    const statuses=results.map(x=>x.status);
    assert.equal(statuses.filter(s=>s===200).length,5);
    assert.equal(statuses.filter(s=>s===429).length,7);
    assert.equal(upstreamCalls,5);
    assert.equal((await pg.query('SELECT used FROM coach_invite_day')).rows[0].used,5);
    assert.equal((await pg.query('SELECT used FROM coach_global_month')).rows[0].used,5);
  });
  await t.test('global daily and monthly budgets reject without incrementing',async()=>{
    await clear();
    await pg.exec("INSERT INTO coach_global_day(day,used) VALUES((now() AT TIME ZONE 'UTC')::date,20)");
    assert.equal((await call()).status,429);
    assert.equal(upstreamCalls,0);
    await clear();
    await pg.exec("INSERT INTO coach_global_month(month,used) VALUES(date_trunc('month', now() AT TIME ZONE 'UTC')::date,100)");
    assert.equal((await call()).status,429);
    assert.equal(upstreamCalls,0);
    assert.equal((await pg.query('SELECT used FROM coach_global_month')).rows[0].used,100);
  });
  await t.test('quota across different invites, using PostgreSQL function directly',async()=>{
    await clear();
    let allowed=0;
    for(let i=0;i<30;i++)if(await reserve(digest('invite '+i)))allowed++;
    assert.equal(allowed,20);
    assert.equal((await pg.query('SELECT used FROM coach_global_day')).rows[0].used,20);
    assert.equal((await pg.query('SELECT COACH_RESERVE(NULL) AS ok')).rows[0].ok,false);
  });
  await t.test('DB failure fails closed, no model call and no secret leakage', async()=>{
    await clear();failDb=true;
    const r=await call();
    assert.equal(r.status,503);
    assert.doesNotMatch(JSON.stringify(await r.json()),/private|test-only/);
    assert.equal(upstreamCalls,0);
  });
  for(const [failure,status] of [['429',429],['500',503],['403',503],['bad-json',503],['block',422],['empty',503],['timeout',503]]){
    await t.test('provider '+failure+' => '+status+'; no fake AI response or secret',async()=>{
      await clear();mode=failure;
      const r=await call();
      assert.equal(r.status,status);
      const data=await r.json();
      assert.equal(Object.keys(data).join(','),'error');
      assert.doesNotMatch(data.error,/private|test-only/);
      assert.equal(upstreamCalls,1);
      assert.equal((await pg.query('SELECT used FROM coach_global_day')).rows[0].used,1);
    });
  }
});
test('RPC privileges: only service_role can execute, no table access',async()=>{
  const row=(await pg.query(`SELECT
    has_function_privilege('anon','public.coach_reserve(text)','EXECUTE') AS anon_ok,
    has_function_privilege('authenticated','public.coach_reserve(text)','EXECUTE') AS auth_ok,
    has_function_privilege('service_role','public.coach_reserve(text)','EXECUTE') AS svc_ok,
    has_table_privilege('service_role','public.coach_global_day','SELECT') AS svc_table`)).rows[0];
  assert.deepEqual(row,{anon_ok:false,auth_ok:false,svc_ok:true,svc_table:false});
  await clear();
  await pg.exec('SET ROLE service_role');
  try { assert.equal((await pg.query('SELECT public.coach_reserve($1) AS ok',[digest('service-role test')])).rows[0].ok,true); }
  finally { await pg.exec('RESET ROLE'); }
});
test('HTTPS RPC uses exact isolated host, secret only in header, strict boolean and fails closed',async()=>{
  let seen; const logs=[];
  const reserve=makeQuotaReservation({env:config,fetchImpl:async(url,options)=>{
    seen={url,options}; return Response.json(true);
  },report:(...args)=>logs.push(args)});
  assert.equal(await reserve(digest('rpc fixture')),true);
  assert.equal(seen.url,'https://abcdefghijklmnopqrst.supabase.co/rest/v1/rpc/coach_reserve');
  assert.equal(seen.options.headers.apikey,'sb_secret_fixture_only');
  assert.equal(seen.options.headers.Authorization,undefined);
  assert.deepEqual(JSON.parse(seen.options.body),{p_hash:digest('rpc fixture')});
  assert.equal(seen.options.redirect,'error');
  assert.equal(getQuotaConfig({...config,COACH_SUPABASE_URL:'https://evil.example'}),null);
  assert.equal(getQuotaConfig({...config,COACH_SUPABASE_URL:'https://otherproject.supabase.co'}),null);
  for(const resp of [()=>Response.json(false),()=>Response.json({allowed:true}),()=>new Response('SECRET', {status:403})]){
      const op=makeQuotaReservation({env:config,fetchImpl:async()=>resp(),report:(...args)=>logs.push(args)});
      if((await resp().clone().text())==='false')assert.equal(await op(digest('rpc fixture')),false);
      else await assert.rejects(()=>op(digest('rpc fixture')),/quota unavailable/);
  }
  assert.doesNotMatch(JSON.stringify(logs),/SECRET|sb_secret_fixture_only/);
});
test.after(async()=>{await close(server);await close(mock);await pg.close();});
