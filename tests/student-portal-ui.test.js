import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {once} from 'node:events';
import {chromium} from 'playwright';
const ref='abcdefghijklmnopqrst',host='https://'+ref+'.supabase.co',key='sb_publishable_fixture';
const first='00000000-0000-4000-8000-000000000001',second='00000000-0000-4000-8000-000000000002';
const dist=resolve('dist');const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml'};
let enabled=true,failWrite=false;
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/api/portal'){res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(enabled?{enabled:true,url:host,publishableKey:key}:{enabled:false}));}
 if(path==='/api/student-coach'){res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify({response:'Ejercicio ficticio generado por el mock de QA.',source:'ai'}));}
 const file=resolve(dist,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(dist+sep)){res.writeHead(403);return res.end();}
 try{res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});res.end(await readFile(file));}catch{res.end();}
});
server.listen(0,'127.0.0.1');await once(server,'listening');const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:390,height:844}});let current, errors=[],progress=new Map();
page.on('pageerror',e=>errors.push(e.message));
function user(id){return{id,aud:'authenticated',role:'authenticated',email:'synthetic@example.test',email_confirmed_at:'2026-12-28T00:00:00Z',created_at:'2026-12-28T00:00:00Z',app_metadata:{provider:'email'},user_metadata:{}}}
function jwt(id){return Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({sub:id,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.fixture';}
await page.route(host+'/**',async route=>{
 const req=route.request(),url=new URL(req.url()),method=req.method(),headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS,HEAD','access-control-allow-headers':'*','content-type':'application/json'};
 const reply=(value,status=200)=>route.fulfill({status,headers,body:JSON.stringify(value)});
 if(method==='OPTIONS')return route.fulfill({status:204,headers});
 if(url.pathname==='/auth/v1/token'){
  const data=req.postDataJSON();if(data.password!=='fixture-password')return reply({error:'invalid_grant',error_description:'Invalid login credentials'},400);
  current=data.email==='second@example.test'?second:first;
  return reply({access_token:jwt(current),refresh_token:'refresh-fixture',expires_in:3600,token_type:'bearer',user:user(current)});
 }
 if(url.pathname==='/auth/v1/user')return reply(user(current));
 if(url.pathname==='/auth/v1/logout')return route.fulfill({status:204,headers});
 if(url.pathname==='/rest/v1/portal_members')return reply([{user_id:current,active:true,adult_confirmed:true}]);
 if(url.pathname==='/rest/v1/portal_progress'&&method==='GET')return reply(Object.entries(progress.get(current)||{}).map(([lesson_id,completed])=>({lesson_id,completed})));
 if(url.pathname==='/rest/v1/portal_progress'&&method==='POST'){
  if(failWrite)return reply({code:'PGRST',message:'test failure'},503);
  const item=req.postDataJSON();assert.equal(item.user_id,current);const p=progress.get(current)||{};p[item.lesson_id]=item.completed;progress.set(current,p);
  return reply({lesson_id:item.lesson_id,completed:item.completed},201);
 }
 return reply({error:'Unexpected path'},404);
});
async function login(email,password){await page.getByLabel('Correo',{exact:true}).fill(email);await page.getByLabel('Contraseña',{exact:true}).fill(password);await page.getByRole('button',{name:'Iniciar sesión',exact:true}).click();}
test('private portal UI through real SDK and mocked Supabase HTTP',async t=>{
 await t.test('disabled portal reports closed and does not display login',async()=>{
  enabled=false;await page.goto(base+'/?portal=beta');await page.getByText('El portal privado aún no está habilitado.',{exact:false}).waitFor();assert.equal(await page.getByRole('button',{name:'Iniciar sesión'}).count(),0);enabled=true;await page.reload();await page.getByLabel('Correo',{exact:true}).waitFor();
 });
 await t.test('bad login fails closed',async()=>{await login('first@example.test','wrong');await page.getByRole('alert').waitFor();assert.match(await page.getByRole('alert').innerText(),/No se pudo iniciar sesión/);assert.equal(await page.locator('.student-main').count(),0);});
 await t.test('valid login opens actual learning content; mobile and desktop no horizontal overflow',async()=>{
  await login('first@example.test','fixture-password');await page.getByRole('heading',{name:'Construye tu siguiente paso.'}).waitFor();
  for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'width '+width);}
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.locator('.student-progress strong').innerText(),'0 / 9');
  assert.match(await page.locator('.student-article').innerText(),/Detecta requisitos de un puesto/);
 });
 await t.test('persisted progress only after successful save; failure not marked',async()=>{
  await page.getByRole('button',{name:'Marcar ejercicio terminado'}).click();await page.getByText('Ejercicio completado y guardado.').waitFor();assert.equal(await page.locator('.student-progress strong').innerText(),'1 / 9');
  await page.getByRole('button',{name:'Redacta tu perfil con evidencia'}).click();failWrite=true;
  await page.getByRole('button',{name:'Marcar ejercicio terminado'}).click();await page.getByRole('alert').waitFor();assert.equal(await page.locator('.student-progress strong').innerText(),'1 / 9');failWrite=false;
 });
 await t.test('coach requires consent, shows mock only when source ai; logout clears session and second student has no progress',async()=>{
  await page.getByRole('button',{name:'AI Coach'}).click();const generate=page.getByRole('button',{name:'Generar orientación'});assert.equal(await generate.isEnabled(),false);await page.getByRole('checkbox').check();await generate.click();await page.getByText('Orientación generada con IA').waitFor();
  await page.getByRole('button',{name:'Cerrar sesión'}).click();await page.getByLabel('Correo',{exact:true}).waitFor();await login('second@example.test','fixture-password');await page.getByRole('heading',{name:'Construye tu siguiente paso.'}).waitFor();assert.equal(await page.locator('.student-progress strong').innerText(),'0 / 9');
  await page.getByRole('button',{name:'Cerrar sesión'}).click();await page.getByLabel('Correo',{exact:true}).waitFor();await login('first@example.test','fixture-password');await page.getByRole('heading',{name:'Construye tu siguiente paso.'}).waitFor();assert.equal(await page.locator('.student-progress strong').innerText(),'1 / 9');await page.reload();await page.getByLabel('Correo',{exact:true}).waitFor();
 });
 assert.deepEqual(errors,[]);
});
test.after(async()=>{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));});
