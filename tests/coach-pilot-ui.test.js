import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { resolve, extname, sep } from 'node:path';
import { chromium } from 'playwright';
import { PGlite } from '@electric-sql/pglite';
import { makeCoachHandler, digest } from '../server/coach/handler.js';
import { createGemini } from '../server/coach/provider.js';
const token='t'.repeat(43);
const env={COACH_ENABLED:'true',COACH_INVITE_HASHES:digest(token),COACH_SUPABASE_PROJECT_REF:'abcdefghijklmnopqrst',COACH_SUPABASE_URL:'https://abcdefghijklmnopqrst.supabase.co',COACH_SUPABASE_SECRET_KEY:'sb_secret_fixture',GEMINI_API_KEY:'synthetic',GEMINI_MODEL:'gemini-test'};
const db=new PGlite();
await db.exec(await readFile(new URL('../db/coach/001_quota.sql',import.meta.url),'utf8'));
let failure=false;
const mock=createServer((req,res)=>{
  req.resume();
  req.on('end',()=>{
    res.setHeader('Content-Type','application/json');
    if(failure){res.writeHead(429);return res.end('{}');}
    res.end(JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:'Ejercicio ficticio: crea una prueba de flujo autenticado.\nVerifica el resultado con una aserción.'}]}}]}));
  });
});
async function listen(server){server.listen(0,'127.0.0.1');await once(server,'listening');return 'http://127.0.0.1:'+server.address().port;}
async function close(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
const mockUrl=await listen(mock);
const handle=makeCoachHandler({env,reserve:async hash=>(await db.query('SELECT coach_reserve($1) AS allowed',[hash])).rows[0].allowed,generate:createGemini({apiKey:'synthetic',model:'gemini-test',baseUrl:mockUrl})});
const dist=resolve('dist');
const mime={'.html':'text/html','.css':'text/css','.js':'application/javascript','.svg':'image/svg+xml','.woff':'font/woff','.jpg':'image/jpeg'};
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/api/coach'){
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    const r=await handle(new Request('http://localhost'+req.url,{method:req.method,headers:req.headers,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})}));
    res.writeHead(r.status,Object.fromEntries(r.headers));return res.end(Buffer.from(await r.arrayBuffer()));
  }
  const file=resolve(dist,'.'+(path==='/'?'/index.html':path));
  if(!file.startsWith(dist+sep)){res.writeHead(403);return res.end();}
  try{const data=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});res.end(data);}
  catch{res.writeHead(404);res.end();}
});
const base=await listen(server);
const browser=await chromium.launch({headless:true, ...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
test('Pilot UI through actual endpoint and generated upstream fixture',async t=>{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await t.test('public landing remains default; no public AI activation',async()=>{
    await page.goto(base);
    assert.match(await page.locator('h1').innerText(),/Tu título no es una estrategia/);
    assert.equal(await page.getByRole('button',{name:'Abrir demo guiada'}).count(),1);
    assert.equal(await page.getByRole('link',{name:/piloto/}).count(),0);
  });
  await t.test('disabled pilot honest state, no form and back link',async()=>{
    env.COACH_ENABLED='false';
    await page.goto(base+'/?coach=pilot');
    await page.getByRole('heading',{name:'Piloto no habilitado'}).waitFor();
    assert.equal(await page.getByLabel('Invitación privada').count(),0);
    assert.equal(await page.getByRole('link',{name:'Volver al diagnóstico gratuito'}).count(),1);
    env.COACH_ENABLED='true';
  });
  await t.test('responsive form has no horizontal overflow at 320,390,768,1280',async()=>{
    await page.goto(base+'/?coach=pilot');
    await page.getByLabel('Invitación privada').waitFor();
    for(const width of [320,390,768,1280]){
      await page.setViewportSize({width,height:844});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'width '+width);
    }
    await page.setViewportSize({width:390,height:844});
  });
  await t.test('consent required; invalid invite blocked; valid invite receives AI result',async()=>{
    const field=page.getByLabel('Invitación privada');
    const submit=page.getByRole('button',{name:'Generar orientación'});
    await field.fill('z'.repeat(43));
    assert.equal(await submit.isEnabled(),false);
    await page.getByRole('checkbox').check();
    assert.equal(await submit.isEnabled(),true);
    assert.equal(await field.evaluate(el=>el.checkValidity()),true);
    await submit.click();
    await page.getByRole('alert').waitFor();
    assert.match(await page.getByRole('alert').innerText(),/Revisa tu invitación/);
    await field.fill(token);
    await page.getByLabel('Área').selectOption('qa');
    await page.getByLabel('Objetivo').selectOption('portfolio');
    await submit.click();
    await page.getByText('RESPUESTA GENERADA POR IA').waitFor();
    assert.match(await page.locator('.pilot-answer').innerText(),/Ejercicio ficticio/);
    assert.equal(await page.getByRole('alert').count(),0);
    assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
  });
  await t.test('provider 429 does not retain previous response, reset erases invite and consent',async()=>{
    failure=true;
    await page.getByRole('button',{name:'Generar orientación'}).click();
    await page.getByRole('alert').waitFor();
    assert.match(await page.getByRole('alert').innerText(),/límite/);
    assert.equal(await page.locator('.pilot-answer').count(),0);
    await page.getByRole('button',{name:'Borrar sesión'}).click();
    assert.equal(await page.getByLabel('Invitación privada').inputValue(),'');
    assert.equal(await page.getByRole('checkbox').isChecked(),false);
    assert.equal(await page.getByRole('alert').count(),0);
    await page.reload();
    await page.getByLabel('Invitación privada').waitFor();
    assert.equal(await page.getByLabel('Invitación privada').inputValue(),'');
  });
  assert.deepEqual(errors,[]);
  await page.close();
});
test.after(async()=>{await browser.close();await close(server);await close(mock);await db.close();});
