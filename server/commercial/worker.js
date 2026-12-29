import {curriculum,lessonIds} from '../../src/portal/curriculum.js';
const PRICE=29900, CURRENCY='mxn', TERMS='2027-01-v1';
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const err=(msg,status)=>json({error:msg},status);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idOK=(id,prefix)=>typeof id==='string'&&new RegExp('^'+prefix+'[A-Za-z0-9_]+$').test(id)&&id.length<160;
function config(env){
 const allowedEmails=(env.COMMERCIAL_TEST_EMAILS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
 const mode=env.CHECKOUT_MODE,ref=env.COMMERCIAL_SUPABASE_PROJECT_REF||'',url=env.COMMERCIAL_SUPABASE_URL||'',origin=env.COMMERCIAL_ORIGIN||'';
 if(env.COMMERCIAL_ENABLED!=='true'||!['test','live'].includes(mode)||!/^https:\/\/[a-z0-9.-]+(?::[0-9]+)?$/.test(origin)||!/^[a-z0-9]{20}$/.test(ref)||ref==='lezogdclqfolggqtqwqe'||url!==`https://${ref}.supabase.co`||!env.COMMERCIAL_SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_publishable_')||!env.COMMERCIAL_SUPABASE_SECRET_KEY?.startsWith('sb_secret_')||!env.STRIPE_SECRET_KEY?.startsWith('sk_'+mode+'_')||!env.STRIPE_WEBHOOK_SECRET?.startsWith('whsec_')|| !allowedEmails.length||allowedEmails.length>10||allowedEmails.some(x=>!/^\S+@\S+\.\S+$/.test(x))||mode==='live' /* release gate: final legal and acceptance, owner onboarding and end-to-end settlement pending */)return null;
 return {mode,origin,url,allowedEmails,publishableKey:env.COMMERCIAL_SUPABASE_PUBLISHABLE_KEY,dbKey:env.COMMERCIAL_SUPABASE_SECRET_KEY,stripeKey:env.STRIPE_SECRET_KEY,webhookSecret:env.STRIPE_WEBHOOK_SECRET};
}
async function limitedText(req,max){
 if(Number(req.headers.get('content-length'))>max)throw new Error('large');
 const reader=req.body?.getReader();if(!reader)return '';
 const decoder=new TextDecoder();let size=0,out='';
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new Error('large');}out+=decoder.decode(value,{stream:true});}return out+decoder.decode();}finally{reader.releaseLock();}
}
async function payload(req){if(req.headers.get('content-type')?.split(';')[0]!=='application/json')throw Error('json');return JSON.parse(await limitedText(req,2048));}
async function signed(raw,header,secret,now=Date.now()){
 const fields=String(header||'').split(',');const ts=fields.filter(x=>x.startsWith('t='));if(ts.length!==1)return false;
 const t=ts[0].slice(2);if(!/^\d{10}$/.test(t)||Math.abs(now/1000-Number(t))>300)return false;
 const signatures=fields.filter(x=>/^v1=[a-f0-9]{64}$/.test(x)).slice(0,10);if(!signatures.length)return false;
 const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 const input=new TextEncoder().encode(t+'.'+raw);
 for(const s of signatures){const bytes=Uint8Array.from(s.slice(3).match(/../g).map(x=>parseInt(x,16)));if(await crypto.subtle.verify('HMAC',k,bytes,input))return true;}
 return false;
}
function dependencies(c,fetchImpl){
 const call=async(url,options={})=>{const res=await fetchImpl(url,{...options,redirect:'error',signal:AbortSignal.timeout(12000)});if(!res.ok)throw Error('upstream');return res.status===204?null:res.json();};
 const db=async(path,method='GET',body)=>call(c.url+'/rest/v1/'+path,{method,headers:{apikey:c.dbKey,'Content-Type':'application/json',Prefer:'return=representation'+(method==='POST'&&path.startsWith('commercial_members?')?',resolution=merge-duplicates':'')},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const rpc=(name,body)=>db('rpc/'+name,'POST',body);
 const stripe=(path,params,key)=>call('https://api.stripe.com/v1/'+path,{method:params?'POST':'GET',headers:{Authorization:'Bearer '+c.stripeKey,'Stripe-Version':'2025-09-30.clover',...(params?{'Content-Type':'application/x-www-form-urlencoded'}:{}),...(key?{'Idempotency-Key':key}:{})},...(params?{body:new URLSearchParams(params)}:{})});
 const verified=async req=>{
  const token=req.headers.get('authorization')||'';if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)||token.length>8192)return null;
  const res=await fetchImpl(c.url+'/auth/v1/user',{headers:{apikey:c.publishableKey,Authorization:token},redirect:'error',signal:AbortSignal.timeout(10000)});
  if([401,403].includes(res.status))return null;if(!res.ok)throw Error('auth unavailable');const u=await res.json();
  return UUID.test(u?.id||'')&&u.email_confirmed_at&&!u.is_anonymous&&u.app_metadata?.providers?.includes('google')&&c.allowedEmails.includes(String(u.email||'').toLowerCase())?u.id:null;
 };
 return {db,rpc,stripe,verified};
}
async function account(d,c,u){
 const members=await d.db('commercial_members?select=terms_version,adult_confirmed&user_id=eq.'+u),member=members[0];
 const orders=await d.db(`commercial_orders?select=state&user_id=eq.${u}&mode=eq.${c.mode}&state=in.(pending,paid,revoked)`);
 const enrolled=member?.adult_confirmed===true&&member.terms_version===TERMS;const state=orders[0]?.state||'none';
 const paid=enrolled&&state==='paid';const progress=paid?await d.db('commercial_progress?select=lesson_id,completed&user_id=eq.'+u):[];
 return {enrolled,state,paid,progress,...(paid?{curriculum}:{})};
}
function checkoutUrl(session,c,order){
 if(!idOK(session?.id,'cs_'+c.mode+'_')||session.livemode!==(c.mode==='live')||session.mode!=='payment'||session.amount_total!==PRICE||session.currency!==CURRENCY||session.client_reference_id!==order||session.metadata?.htf_order!==order)return null;
 if(session.status!=='open'||typeof session.url!=='string')return null;
 try{return new URL(session.url).origin==='https://checkout.stripe.com'?session.url:null;}catch{return null;}
}
async function checkout(d,c,u){
 const row=await d.rpc('commercial_begin_order',{p_user:u,p_mode:c.mode,p_terms:TERMS});
 if(row.state==='forbidden')return err('Acepta las condiciones y confirma tu mayoría de edad.',403);
 if(row.state!=='pending')return err('Ya tienes una compra o está en revisión.',409);
 if(!UUID.test(row.order_id)||row.user_id!==u||row.amount!==PRICE||row.currency!==CURRENCY||row.mode!==c.mode)throw Error('order invalid');
 let session;
 if(row.session_id){if(!idOK(row.session_id,'cs_'+c.mode+'_'))throw Error('session invalid');session=await d.stripe('checkout/sessions/'+row.session_id);}
 else {
  // Stripe idempotency keys expire; do not create a second uncertain payment after that window.
  if(Date.now()-Date.parse(row.created_at)>22*3600000)return err('Hay una compra pendiente de revisión. Contacta a soporte.',409);
  session=await d.stripe('checkout/sessions',{
   mode:'payment','payment_method_types[0]':'card','line_items[0][price_data][currency]':CURRENCY,'line_items[0][price_data][unit_amount]':String(PRICE),'line_items[0][price_data][product_data][name]':'Hackea tu Futuro · 3 rutas y 9 ejercicios','line_items[0][quantity]':'1',
   client_reference_id:row.order_id,'metadata[htf_order]':row.order_id,'payment_intent_data[metadata][htf_order]':row.order_id,
   success_url:c.origin+'/?portal=alumnos&resultado=verificar',cancel_url:c.origin+'/?portal=alumnos&resultado=cancelado'
  },'htf-'+row.order_id);
 }
 const url=checkoutUrl(session,c,row.order_id);
 if(!url)return err('Tu compra está pendiente de confirmación. Actualiza el estado antes de intentar otra vez.',409);
 if(!await d.rpc('commercial_set_session',{p_order:row.order_id,p_session:session.id}))return err('Compra pendiente de revisión.',409);
 return json({url});
}
async function applyEvent(d,c,event){
 if(event?.livemode!==(c.mode==='live'))return false;
 const obj=event.data?.object||{};let orderId,session,forcedRevoke=false;
 if(['checkout.session.completed','checkout.session.expired','checkout.session.async_payment_succeeded'].includes(event.type)){
  orderId=obj.metadata?.htf_order;if(!UUID.test(orderId||''))return true;if(!idOK(obj.id,'cs_'+c.mode+'_'))return false;
  session=await d.stripe('checkout/sessions/'+obj.id);
 }else if(['charge.refunded','charge.dispute.created'].includes(event.type)){
  if(!idOK(obj.payment_intent,'pi_'))return true;
  const intent=await d.stripe('payment_intents/'+obj.payment_intent+'?expand[]=latest_charge');orderId=intent.metadata?.htf_order;
  if(!UUID.test(orderId||''))return true;
  forcedRevoke=event.type==='charge.dispute.created'||intent.latest_charge?.amount_refunded>0;
 }else return true;
 const rows=await d.db('commercial_orders?select=*&order_id=eq.'+orderId+'&mode=eq.'+c.mode);const row=rows[0];
 if(!row||!row.session_id)return false;
 if(!session)session=await d.stripe('checkout/sessions/'+row.session_id);
 if(session.id!==row.session_id||session.client_reference_id!==orderId||session.metadata?.htf_order!==orderId||session.livemode!==(c.mode==='live')||session.mode!=='payment'||session.currency!==CURRENCY||session.amount_total!==PRICE||row.amount!==PRICE||row.currency!==CURRENCY)return false;
 const common={p_order:orderId,p_user:row.user_id,p_mode:c.mode,p_session:session.id};
 if(session.status==='expired')return d.rpc('commercial_apply_payment',{...common,p_intent:null,p_state:'expired'});
 if(session.status!=='complete'||session.payment_status!=='paid'||!idOK(session.payment_intent,'pi_'))return false;
 const intent=await d.stripe('payment_intents/'+session.payment_intent+'?expand[]=latest_charge');const charge=intent.latest_charge;
 if(intent.id!==session.payment_intent||intent.livemode!==(c.mode==='live')||intent.metadata?.htf_order!==orderId||intent.currency!==CURRENCY||intent.amount_received!==PRICE||intent.status!=='succeeded'||!charge||typeof charge!=='object'||charge.payment_intent!==intent.id||charge.amount!==PRICE||charge.currency!==CURRENCY||charge.paid!==true)return false;
 if(['charge.refunded','charge.dispute.created'].includes(event.type)&&obj.payment_intent!==intent.id)return false;
 if(typeof charge.amount_refunded!=='number'||typeof charge.disputed!=='boolean')return false;
 return d.rpc('commercial_apply_payment',{...common,p_intent:intent.id,p_state:forcedRevoke||charge.amount_refunded>0||charge.disputed?'revoked':'paid'});
}
export function makeWorker(fetchImpl=fetch,now=()=>Date.now()){
 return {async fetch(req,env){
  const url=new URL(req.url);if(!url.pathname.startsWith('/api/'))return env.ASSETS.fetch(req);
  if(!url.pathname.startsWith('/api/commercial/'))return err('No disponible.',404);
  const c=config(env),path=url.pathname.slice('/api/commercial/'.length);
  if(path==='config'&&req.method==='GET')return json(c&&url.origin===c.origin?{enabled:true,mode:c.mode,price:PRICE,currency:CURRENCY,terms:TERMS,url:c.url,publishableKey:c.publishableKey}:{enabled:false});
  if(!c||url.origin!==c.origin)return err('Portal aún no disponible.',503);
  const d=dependencies(c,fetchImpl);
  try{
   if(path==='webhook'&&req.method==='POST'){
    let raw;try{raw=await limitedText(req,128*1024);}catch{return err('Payload inválido.',400);}
    if(!await signed(raw,req.headers.get('stripe-signature'),c.webhookSecret,now()))return err('Firma inválida.',400);
    let event;try{event=JSON.parse(raw);}catch{return err('Payload inválido.',400);}
    if(!await applyEvent(d,c,event))return err('No conciliado; reintentar.',503);return json({received:true});
   }
   if(req.method!=='GET'&&req.method!=='POST')return err('Método no permitido.',405);
   if(req.method==='POST'&&req.headers.get('origin')!==c.origin)return err('Origen no permitido.',403);
   const u=await d.verified(req);if(!u)return err('Inicia sesión nuevamente con Google.',401);
   if(path==='account'&&req.method==='GET')return json(await account(d,c,u));
   if(path==='account'&&req.method==='POST'){
    let body;try{body=await payload(req);}catch{return err('Solicitud inválida.',400);}
    if(body?.adult!==true||body.terms!==TERMS||body.accepted!==true)return err('Confirma mayoría de edad y aceptación.',400);
    await d.db('commercial_members?on_conflict=user_id','POST',{user_id:u,adult_confirmed:true,terms_version:TERMS,accepted_at:new Date(now()).toISOString()});return json(await account(d,c,u));
   }
   if(path==='checkout'&&req.method==='POST')return await checkout(d,c,u);
   if(path==='progress'&&req.method==='POST'){
    let body;try{body=await payload(req);}catch{return err('Solicitud inválida.',400);}
    if(!lessonIds.includes(body?.lessonId)||typeof body.completed!=='boolean')return err('Ejercicio inválido.',400);
    if(!await d.rpc('commercial_save_progress',{p_user:u,p_mode:c.mode,p_terms:TERMS,p_lesson:body.lessonId,p_completed:body.completed}))return err('No tienes acceso activo.',403);
    return json({saved:true});
   }
   return err('No disponible.',404);
  }catch{return err('Servicio temporalmente no disponible. Intenta más tarde.',503);}
 }};
}
export default makeWorker();
