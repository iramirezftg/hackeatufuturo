import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {getPortalConfig,portalConfigHandler} from '../server/portal/config.js';
import {makeStudentCoach} from '../server/portal/student-coach.js';
import {digest} from '../server/coach/handler.js';
const uid='00000000-0000-4000-8000-000000000001', uid2='00000000-0000-4000-8000-000000000002', uid3='00000000-0000-4000-8000-000000000003';
const env={PORTAL_ENABLED:'true',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'feat/coach-private-pilot',COACH_SUPABASE_PROJECT_REF:'abcdefghijklmnopqrst',COACH_SUPABASE_URL:'https://abcdefghijklmnopqrst.supabase.co',COACH_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',COACH_SUPABASE_SECRET_KEY:'sb_secret_fixture',COACH_ENABLED:'true',COACH_INVITE_HASHES:digest('x'.repeat(43)),GEMINI_API_KEY:'fixture',GEMINI_MODEL:'gemini-test-model'};
const scene={role:'qa',level:'junior',goal:'interview',consent:true};
const req=(body=scene,token='a.b.c')=>new Request('https://example.test/api/student-coach',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)});
test('only exact preview branch exposes publishable portal config; no secret in GET',async()=>{
 assert.deepEqual(getPortalConfig({...env,PORTAL_ENABLED:'false'}),{enabled:false});
 assert.deepEqual(getPortalConfig({...env,VERCEL_ENV:'production'}),{enabled:false});
 assert.deepEqual(getPortalConfig({...env,VERCEL_GIT_COMMIT_REF:'main'}),{enabled:false});
 assert.deepEqual(getPortalConfig({...env,COACH_SUPABASE_URL:'https://attacker.test'}),{enabled:false});
 const r=portalConfigHandler(new Request('https://example.test/api/portal'),env);assert.equal(r.status,200);assert.deepEqual(await r.json(),{enabled:true,url:env.COACH_SUPABASE_URL,publishableKey:env.COACH_SUPABASE_PUBLISHABLE_KEY});
});
test('real Postgres RLS and constraints separate two students, exclude unapproved accounts',async()=>{
 const pg=new PGlite();
 try{
  await pg.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY); CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub',true),'')::uuid $$; GRANT USAGE ON SCHEMA auth TO authenticated; GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated; INSERT INTO auth.users VALUES('${uid}'),('${uid2}'),('${uid3}');`);
  await pg.exec(await readFile(new URL('../db/portal/001_student_portal.sql',import.meta.url),'utf8'));
  await pg.exec(`INSERT INTO public.portal_members(user_id,active,adult_confirmed) VALUES ('${uid}',true,true),('${uid2}',true,true),('${uid3}',true,false);`);
  const as=async id=>{await pg.exec("RESET ROLE");await pg.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[id]);await pg.exec("SET ROLE authenticated");};
  await as(uid);
  assert.equal((await pg.query('SELECT user_id FROM public.portal_members')).rows.length,1);
  await pg.query('INSERT INTO public.portal_progress VALUES($1,$2,true)',[uid,'cv-1']);
  await assert.rejects(()=>pg.query('INSERT INTO public.portal_progress VALUES($1,$2,true)',[uid2,'cv-2']));
  await assert.rejects(()=>pg.query('INSERT INTO public.portal_progress VALUES($1,$2,true)',[uid,'invalid']));
  await assert.rejects(()=>pg.exec('UPDATE public.portal_members SET active=true'));
  await as(uid2);
  assert.equal((await pg.query('SELECT * FROM public.portal_progress')).rows.length,0);
  await pg.query('INSERT INTO public.portal_progress VALUES($1,$2,true)',[uid2,'portfolio-1']);
  assert.equal((await pg.query('SELECT * FROM public.portal_progress')).rows[0].lesson_id,'portfolio-1');
  await as(uid);assert.equal((await pg.query('SELECT * FROM public.portal_progress')).rows[0].lesson_id,'cv-1');
  await as(uid3);assert.equal((await pg.query('SELECT * FROM public.portal_members')).rows.length,0);
  await assert.rejects(()=>pg.query('INSERT INTO public.portal_progress VALUES($1,$2,true)',[uid3,'cv-1']));
  await pg.exec('RESET ROLE; SET ROLE anon');await assert.rejects(()=>pg.query('SELECT * FROM public.portal_progress'));await pg.exec('RESET ROLE');
 }finally{await pg.close();}
});
test('student AI validates real identity, verified email, membership, quota and consent before model',async()=>{
 let state='ok',calls=[],reservations=0,modelCalls=0;
 const handler=makeStudentCoach({env,fetchImpl:async(url,opts)=>{
  calls.push(url); assert.equal(opts.headers.apikey,env.COACH_SUPABASE_PUBLISHABLE_KEY);assert.equal(opts.redirect,'error');
  if(url.includes('/auth/v1/user')){
    if(state==='auth')return new Response(null,{status:401});
    return Response.json({id:uid,is_anonymous:state==='anon',email_confirmed_at:state==='unconfirmed'?null:'2026'});
  }
  return Response.json(state==='member'?[]:[{user_id:uid,active:true,adult_confirmed:state!=='minor'}]);
 },reserve:async h=>{assert.equal(h,digest('student:'+uid));reservations++;return state!=='quota';},generate:async input=>{modelCalls++;assert.deepEqual(input,scene);return 'Practice case';}});
 assert.equal((await handler(req({...scene,consent:false}))).status,400);
 assert.equal((await handler(req(scene,'bad'))).status,401);
 assert.equal(calls.length,0);
 for(const [mode,status] of [['auth',401],['anon',401],['unconfirmed',401],['member',403],['minor',403]]){state=mode;assert.equal((await handler(req())).status,status);}
 assert.equal(reservations,0);assert.equal(modelCalls,0);
 state='quota';assert.equal((await handler(req())).status,429);assert.equal(modelCalls,0);
 state='ok';assert.deepEqual(await (await handler(req())).json(),{response:'Practice case',source:'ai'});assert.equal(modelCalls,1);
});
