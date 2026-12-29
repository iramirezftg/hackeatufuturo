import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCoachHistory, requestCoachChat } from '../src/lib/coachChat.js';

const opts = {prompt:'¿Cómo explico un proyecto?',token:'fixture-local', pairs:[]};
const fake = (status, data, invalidJson = false) => async () => ({status, ok:status>=200&&status<300, json:async()=>{if(invalidJson)throw Error('invalid json');return data;}});
test('first question sends empty history and auth contract; no synthetic greeting',async()=>{
  let called = 0;
  const result = await requestCoachChat({...opts, fetchImpl: async(url, req)=>{
    called++;
    assert.equal(url,'/api/ai/chat');
    assert.equal(req.method,'POST');
    assert.equal(req.headers.Authorization,'Bearer fixture-local');
    assert.deepEqual(JSON.parse(req.body), {prompt:opts.prompt, history:[]});
    return {status:200,ok:true,json:async()=>({response:'Respuesta fixture'})};
  }});
  assert.equal(called,1);
  assert.deepEqual(result,{kind:'answer',message:'Respuesta fixture'});
});
test('history alternates user/model, omits incomplete pairs, limits to six exchanges',()=>{
  const pairs = Array.from({length:8},(_,i)=>({prompt:'p'+i,response:'r'+i}));
  pairs.push({prompt:'incomplete',response:''});
  const history = buildCoachHistory(pairs);
  assert.equal(history.length,12);
  assert.deepEqual(history[0],{role:'user',parts:[{text:'p2'}]});
  assert.deepEqual(history[11],{role:'model',parts:[{text:'r7'}]});
  assert.ok(history.every((entry,i)=>entry.role===(i%2?'model':'user')));
});
test('success preserves previous complete exchange and trims current prompt',async()=>{
  const pairs = [{prompt:'Primera pregunta',response:'Primera respuesta'}];
  const result=await requestCoachChat({...opts,prompt:' otra ',pairs,fetchImpl:async(url,req)=>{
    assert.deepEqual(JSON.parse(req.body),{prompt:'otra',history:[{role:'user',parts:[{text:'Primera pregunta'}]},{role:'model',parts:[{text:'Primera respuesta'}]}]});
    return {status:200,ok:true,json:async()=>({response:' segunda respuesta '})};
  }});
  assert.equal(result.message,'segunda respuesta');
});
test('offline response is never an answer',async()=>{
  const result=await requestCoachChat({...opts,fetchImpl:fake(200,{response:'(Modo Offline) ejemplo'})});
  assert.equal(result.kind,'offline');
  assert.match(result.message,/no fue respondida por IA/);
});
for (const [status,message] of [[404,/backend/],[401,/sesión/],[403,/sesión/],[429,/límite/],[503,/no está disponible/],[500,/no está disponible/]]) {
  test('HTTP '+status+' yields unavailable, not a fabricated answer',async()=>{
    const result=await requestCoachChat({...opts,fetchImpl:fake(status,{error:'irrelevant'})});
    assert.equal(result.kind,'unavailable');
    assert.match(result.message,message);
  });
}
test('HTML instead of JSON and missing/blank response are rejected',async()=>{
  for(const fetchImpl of [fake(200,{},true),fake(200,{}),fake(200,{response:'  '})]){
    const result=await requestCoachChat({...opts,fetchImpl});
    assert.equal(result.kind,'unavailable');
    assert.match(result.message,/respuesta válida/);
  }
});
test('no token, no prompt and oversized prompt never call the endpoint',async()=>{
  const fail=()=>{throw Error('unexpected request')};
  assert.equal((await requestCoachChat({...opts,token:null,fetchImpl:fail})).kind,'unavailable');
  assert.equal((await requestCoachChat({...opts,prompt:'   ',fetchImpl:fail})).kind,'invalid');
  assert.equal((await requestCoachChat({...opts,prompt:'a'.repeat(2001),fetchImpl:fail})).kind,'invalid');
});
test('network error is reported without exposing internals or returning fake answer',async()=>{
  const result=await requestCoachChat({...opts,fetchImpl:async()=>{throw Error('fixture secret internals')}});
  assert.equal(result.kind,'unavailable');
  assert.doesNotMatch(result.message,/fixture secret/);
});
