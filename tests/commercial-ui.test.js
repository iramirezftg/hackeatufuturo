import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {once} from 'node:events';
import {chromium} from 'playwright';
import {curriculum} from '../src/portal/curriculum.js';
const id='00000000-0000-4000-8000-000000000001',host='https://abcdefghijklmnopqrst.supabase.co';
const user={id,aud:'authenticated',role:'authenticated',email:'qa@example.test',email_confirmed_at:'2026-12-28T00:00:00Z',created_at:'2026-12-28T00:00:00Z',app_metadata:{provider:'google',providers:['google']},user_metadata:{}};
const token=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({sub:id,role:'authenticated',aud:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.fixture';
const fakeSession={access_token:token,refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user};
let enabled=false,paid=false,enrolled=false,marked=false;
const dist=resolve('dist'),mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{const path=new URL(req.url,'http://localhost').pathname;
 if(path.startsWith('/api/commercial/')){res.setHeader('content-type','application/json');
  if(path.endsWith('/config'))return res.end(JSON.stringify(enabled?{enabled:true,mode:'test',price:29900,currency:'mxn',terms:'2027-01-v1',url:host,publishableKey:'sb_publishable_fixture'}:{enabled:false}));
  if(req.headers.authorization!=='Bearer '+token){res.statusCode=401;return res.end(JSON.stringify({error:'Invalid session'}));}
  if(path.endsWith('/account')){if(req.method==='POST'){let raw='';for await(const part of req)raw+=part;const b=JSON.parse(raw);assert.equal(b.adult,true);assert.equal(b.accepted,true);enrolled=true;}
   return res.end(JSON.stringify({enrolled,paid,state:paid?'paid':'none',progress:marked?[{lesson_id:'cv-1',completed:true}]:[],...(paid?{curriculum}:{})}));}
  if(path.endsWith('/checkout'))return res.end(JSON.stringify({url:'https://checkout.stripe.com/c/pay/test'}));
  if(path.endsWith('/progress')){marked=true;return res.end(JSON.stringify({saved:true}));}
 }
 const file=resolve(dist,'.'+(path==='/'?'/index.html':path));if(!file.startsWith(dist+sep)){res.writeHead(403);return res.end();}try{const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'});res.end(bytes);}catch{res.writeHead(404);res.end();}
});server.listen(0,'127.0.0.1');await once(server,'listening');const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route(host+'/**',async route=>{const path=new URL(route.request().url()).pathname;const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','content-type':'application/json'};if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});if(path.endsWith('/user'))return route.fulfill({status:200,headers,body:JSON.stringify(user)});if(path.endsWith('/logout'))return route.fulfill({status:204,headers});return route.fulfill({status:200,headers,body:JSON.stringify(fakeSession)});});
test('commercial portal through rendered browser (simulated providers)',async t=>{
 await t.test('disabled prod remains closed',async()=>{await page.goto(base+'/?portal=alumnos');await page.getByText('El registro y los cobros aún no están habilitados.').waitFor();assert.equal(await page.getByRole('button',{name:'Continuar con Google'}).count(),0);});
 await t.test('staging displays test and Google sign-in',async()=>{enabled=true;await page.reload();await page.getByRole('button',{name:'Continuar con Google'}).waitFor();await page.getByText('MODO PRUEBA · SIN COBROS REALES').waitFor();});
 await t.test('verified session requires both consent checks',async()=>{await page.evaluate(s=>sessionStorage.setItem('htf-commercial-session',JSON.stringify(s)),fakeSession);await page.reload();await page.getByRole('button',{name:'Crear mi cuenta'}).waitFor();assert.equal(await page.getByRole('button',{name:'Crear mi cuenta'}).isEnabled(),false);await page.getByLabel('Tengo 18 años o más.').check();assert.equal(await page.getByRole('button',{name:'Crear mi cuenta'}).isEnabled(),false);await page.getByLabel('He leído y acepto las condiciones y el aviso.').check();await page.getByRole('button',{name:'Crear mi cuenta'}).click();await page.getByRole('button',{name:'Simular pago en Stripe'}).waitFor();assert.equal(await page.locator('.student-progress').count(),0);});
 await t.test('server confirmation unlocks, progress updates and mobile viewport fits',async()=>{paid=true;await page.getByRole('button',{name:'Actualizar estado del pago'}).click();await page.getByRole('heading',{name:'Detecta requisitos de un puesto'}).waitFor();assert.equal(await page.locator('.student-progress strong').innerText(),'0 / 9');await page.getByRole('button',{name:'Marcar ejercicio terminado'}).click();await page.getByText('1 / 9',{exact:true}).waitFor();for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'viewport '+width);}await page.getByRole('button',{name:'Cerrar sesión'}).click();await page.getByRole('button',{name:'Continuar con Google'}).waitFor();assert.equal(await page.locator('.student-progress').count(),0);});
 assert.deepEqual(errors,[]);
});test.after(async()=>{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));});
