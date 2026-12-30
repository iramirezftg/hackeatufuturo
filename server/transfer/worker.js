import {curriculum,lessonIds} from '../../src/portal/curriculum.js';
const PRICE=29900,CURRENCY='mxn';
const SHARED_HTF='lezogdclqfolggqtqwqe',UNRELATED_GENERA='ardnmwfitxvbzrbxsmim',BOOTSTRAP_OWNER='00000000-0000-0000-0000-000000000000';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}}),err=(error,status)=>json({error},status);
function config(env){
 const mode=env.TRANSFER_MODE,ref=env.TRANSFER_SUPABASE_PROJECT_REF||'',url=env.TRANSFER_SUPABASE_URL||'',origin=env.TRANSFER_ORIGIN||'',owner=env.TRANSFER_OWNER_ID||'';
 const bootstrap=mode==='test'&&env.TRANSFER_BOOTSTRAP_TEST_ONLY==='true'&&!owner;
 const allowed=(env.TRANSFER_TEST_EMAILS||'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean);
 const terms=env.TRANSFER_TERMS_VERSION||'',duration=Number(env.TRANSFER_ACCESS_MONTHS),support=String(env.TRANSFER_SUPPORT_EMAIL||''),whatsapp=String(env.TRANSFER_WHATSAPP||''),name=String(env.TRANSFER_OWNER_NAME||''),address=String(env.TRANSFER_OWNER_ADDRESS||'');
 if(env.TRANSFER_ENABLED!=='true'||!['test','live'].includes(mode)||!/^https:\/\/[a-z0-9.-]+(?::[0-9]+)?$/.test(origin)||!/^[a-z0-9]{20}$/.test(ref)||ref===UNRELATED_GENERA||(ref===SHARED_HTF?(env.TRANSFER_USE_EXISTING_HTF!=='true'):env.TRANSFER_USE_EXISTING_HTF==='true')||url!==`https://${ref}.supabase.co`||!env.TRANSFER_SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_publishable_')||!env.TRANSFER_SUPABASE_SECRET_KEY?.startsWith('sb_secret_')||(!bootstrap&&(!UUID.test(owner)||owner===BOOTSTRAP_OWNER))||!/^202[0-9]-[a-z0-9-]{1,50}$/.test(terms)||![0,12].includes(duration)||!EMAIL.test(support)||!/^52\d{10}$/.test(whatsapp)||name.length<3||name.length>150||address.length<10||address.length>400)return null;
 if(env.TRANSFER_BOOTSTRAP_TEST_ONLY==='true'&&(!bootstrap||allowed.length!==1))return null;
 if(mode==='test'&&(!allowed.length||allowed.some(e=>!EMAIL.test(e))||allowed.length>10))return null;
 if(mode==='live'&&(env.TRANSFER_PUBLIC_APPROVED!=='true'||env.TRANSFER_LEGAL_APPROVED_VERSION!==terms||!env.TRANSFER_VERIFIED_STAGING_RELEASE||env.TRANSFER_VERIFIED_STAGING_RELEASE.length<7))return null;
 return {mode,ref,url,origin,owner:bootstrap?BOOTSTRAP_OWNER:owner,bootstrap,allowed,terms,duration,support,whatsapp,name,address,publishableKey:env.TRANSFER_SUPABASE_PUBLISHABLE_KEY,dbKey:env.TRANSFER_SUPABASE_SECRET_KEY};
}
function legal(c){
 const duration=c.duration===12?'12 meses desde la activación':'Sin fecha de vencimiento predefinida mientras el servicio esté disponible';
 const test=c.mode==='test';
 return {version:c.terms,mode:c.mode,title:'Hackea tu Futuro | Aviso y condiciones',owner:c.name,address:c.address,support:c.support,whatsapp:c.whatsapp,duration,sections:[
 ['Aviso de privacidad',`Responsable: ${c.name}, con domicilio en ${c.address}. Contacto para privacidad y atención: ${c.support}. Al iniciar sesión con Google recibimos los datos básicos de tu cuenta (identificador, nombre y correo verificado) para autenticarte. Registramos la declaración de mayoría de edad, el consentimiento, la referencia de solicitud, el estado del pago y el avance de las actividades. No solicitamos contraseñas de Google, números de tarjeta ni datos bancarios en la plataforma.`],
 ['Finalidades y proveedores','Usamos esos datos para crear y proteger la cuenta, brindar el servicio educativo, gestionar la matrícula, verificar el pago y atender solicitudes. Google, Supabase y Cloudflare prestan los servicios técnicos de autenticación, base de datos y alojamiento; sus servidores pueden encontrarse fuera de México. No vendemos datos ni los utilizamos para publicidad ajena. No compartas CV, información sensible ni comprobantes bancarios en el portal.'],
 ['Derechos y conservación',`Puedes solicitar acceso, rectificación, cancelación u oposición (ARCO), limitar el uso o revocar el consentimiento escribiendo a ${c.support}; indica la solicitud y un medio seguro para acreditar tu identidad. Conservamos la cuenta y avance mientras sean necesarios para prestar el servicio y los registros de pago durante los plazos legales aplicables. Los cambios del aviso se publicarán aquí; solicitudes y reclamaciones se atienden mediante el mismo correo.`],
 ['Qué incluye','Registro gratuito para personas de 18 años o más. El paquete incluye tres rutas (CV/LinkedIn, portafolio y entrevistas), nueve ejercicios y seguimiento del avance. No incluye mentoría individual, certificados, evaluación de CV, AI Coach ilimitado ni garantía de empleo.'],
 ['Precio y entrega',`Precio total: $299 MXN, un solo pago por el paquete, sin renovación automática. ${duration}. El registro no constituye una compra. Solicita los datos bancarios exclusivamente a través del contacto oficial de WhatsApp. Confirma el importe y la referencia antes de transferir. El acceso se activa tras verificar el abono efectivo, en hasta dos días hábiles. Te proporcionaremos comprobante de la operación a solicitud y atenderemos las obligaciones fiscales aplicables.`],
 ['Cancelación, reembolso y atención',`Puedes cancelar la solicitud antes de transferir. Una vez realizado el pago, escribe a ${c.support} para solicitar aclaración, cancelación o devolución; se atenderá conforme a la Ley Federal de Protección al Consumidor y demás derechos aplicables. Si no podemos entregar el acceso adquirido, resolveremos contigo la activación o la devolución correspondiente. Solo con una devolución efectivamente realizada se desactiva el acceso. No se limita ningún derecho legal del consumidor.`],
 ...(test?[['Entorno de prueba','Solo para cuentas autorizadas y datos ficticios. No hagas transferencias reales. No existe una contratación en este entorno.']]:[])
 ]};
}
async function body(req,max=4096){if(req.headers.get('content-type')?.split(';')[0]!=='application/json'||Number(req.headers.get('content-length'))>max)throw Error('invalid');const reader=req.body?.getReader();if(!reader)throw Error('body');let n=0,s='';const decoder=new TextDecoder();try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>max){await reader.cancel();throw Error('large');}s+=decoder.decode(value,{stream:true});}return JSON.parse(s+decoder.decode());}finally{reader.releaseLock();}}
async function digest(s){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(b=>b.toString(16).padStart(2,'0')).join('');}
function dependencies(c,fetchImpl){
 const db=async(path,method='GET',payload)=>{const r=await fetchImpl(c.url+'/rest/v1/'+path,{method,headers:{apikey:c.dbKey,'Content-Type':'application/json',Prefer:'return=representation'+(path.startsWith('htf_transfer_members?')&&method==='POST'?',resolution=merge-duplicates':'')},...(payload===undefined?{}:{body:JSON.stringify(payload)}),redirect:'error',signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('database');return r.status===204?null:r.json();};
 const rpc=(name,payload)=>db('rpc/'+name,'POST',payload);
 const verify=async req=>{const token=req.headers.get('authorization')||'';if(token.length>8192||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))return null;const r=await fetchImpl(c.url+'/auth/v1/user',{headers:{apikey:c.publishableKey,Authorization:token},redirect:'error',signal:AbortSignal.timeout(10000)});if([401,403].includes(r.status))return null;if(!r.ok)throw Error('auth');const u=await r.json();const email=String(u?.email||'').toLowerCase();return UUID.test(u?.id||'')&&EMAIL.test(email)&&u.email_confirmed_at&&!u.is_anonymous&&u.app_metadata?.providers?.includes('google')&&(c.mode==='live'||c.allowed.includes(email))?u.id:null;};
 return {db,rpc,verify};
}
async function account(d,c,u){
 const members=await d.db('htf_transfer_members?select=terms_version,adult_confirmed&user_id=eq.'+u+'&mode=eq.'+c.mode),m=members[0];
 const rows=await d.db(`htf_transfer_orders?select=order_id,state,access_until&user_id=eq.${u}&mode=eq.${c.mode}`),o=rows[0];
 const enrolled=m?.terms_version===c.terms&&m?.adult_confirmed===true,expired=o?.state==='paid'&&o.access_until&&Date.parse(o.access_until)<=Date.now(),state=expired?'expired':o?.state||'none',paid=enrolled&&state==='paid';
 const progress=paid?await d.db('htf_transfer_progress?select=lesson_id,completed&user_id=eq.'+u+'&mode=eq.'+c.mode):[];
 return {isOwner:u===c.owner,enrolled,state,paid,orderId:o?.order_id||null,accessUntil:o?.access_until||null,progress,...(paid?{curriculum}:{})};
}
export function makeTransferWorker(fetchImpl=fetch){return {async fetch(req,env){
 const url=new URL(req.url),path=url.pathname;
 if(!path.startsWith('/api/'))return env.ASSETS.fetch(req);
 if(!path.startsWith('/api/transfer/'))return err('No disponible.',404);
 const c=config(env),route=path.slice('/api/transfer/'.length);
 if(route==='config'&&req.method==='GET')return json(c&&url.origin===c.origin?{enabled:true,mode:c.mode,url:c.url,publishableKey:c.publishableKey,price:PRICE,currency:CURRENCY,terms:c.terms,whatsapp:c.whatsapp,support:c.support,duration:c.duration}:{enabled:false});
 if(!c||url.origin!==c.origin)return err('El portal aún no está habilitado.',503);
 if(route==='legal'&&req.method==='GET')return json(legal(c));
 if(c.bootstrap&&(req.method!=='GET'||route.startsWith('admin/')))return err('Registro de prueba aún no disponible.',503);
 if(!['GET','POST'].includes(req.method))return err('Método no permitido.',405);
 if(req.method==='POST'&&req.headers.get('origin')!==c.origin)return err('Origen no permitido.',403);
 const d=dependencies(c,fetchImpl);
 try{
  const u=await d.verify(req);if(!u)return err('Inicia sesión nuevamente con Google.',401);
  if(route==='account'&&req.method==='GET')return json(await account(d,c,u));
  if(route==='account'&&req.method==='POST'){
   let b;try{b=await body(req);}catch{return err('Solicitud inválida.',400);}
   if(b?.adult!==true||b?.accepted!==true||b?.terms!==c.terms)return err('Confirma tu mayoría de edad y acepta el aviso y condiciones.',400);
   const previous=await d.db('htf_transfer_members?select=terms_version&user_id=eq.'+u+'&mode=eq.'+c.mode);
   if(previous[0]?.terms_version!==c.terms)await d.db('htf_transfer_members?on_conflict=user_id,mode','POST',{user_id:u,mode:c.mode,terms_version:c.terms,adult_confirmed:true,accepted_at:new Date().toISOString()});
   return json(await account(d,c,u));
  }
  if(route==='order'&&req.method==='POST'){
   if(u===c.owner)return err('Usa una cuenta de alumno para solicitar matrícula.',403);
   const o=await d.rpc('htf_transfer_begin',{p_user:u,p_mode:c.mode,p_terms:c.terms});
   if(o?.state==='forbidden')return err('Completa tu registro primero.',403);
   if(!UUID.test(o?.order_id||'')||o.amount!==PRICE||o.currency!==CURRENCY)return err('Solicitud no disponible.',503);
   return json({orderId:o.order_id,state:o.state,amount:PRICE,currency:CURRENCY});
  }
  if(route==='progress'&&req.method==='POST'){
   let b;try{b=await body(req);}catch{return err('Solicitud inválida.',400);}
   if(!lessonIds.includes(b?.lessonId)||typeof b.completed!=='boolean')return err('Ejercicio inválido.',400);
   if(!await d.rpc('htf_transfer_progress_save',{p_user:u,p_mode:c.mode,p_terms:c.terms,p_lesson:b.lessonId,p_completed:b.completed}))return err('No tienes acceso activo.',403);
   return json({saved:true});
  }
  if(route.startsWith('admin/')){
   if(u!==c.owner)return err('Acceso exclusivo del administrador.',403);
   if(route==='admin/orders'&&req.method==='GET'){
    const query=url.searchParams.get('order');if(query&&!UUID.test(query))return err('Referencia inválida.',400);
    const data=await d.db('htf_transfer_orders?select=order_id,state,created_at,reviewed_at,access_until,amount,currency&mode=eq.'+c.mode+(query?'&order_id=eq.'+query:'&order=created_at.desc&limit=50'));
    return json({orders:data});
   }
   if(route==='admin/review'&&req.method==='POST'){
    let b;try{b=await body(req);}catch{return err('Solicitud inválida.',400);}
    if(!UUID.test(b?.orderId||'')||!['paid','refunded'].includes(b?.action)||b.confirmed!==true)return err('Confirma la operación.',400);
    let hash=null;
    if(b.action==='paid'){
     const reference=typeof b.bankReference==='string'?b.bankReference.trim().toUpperCase().replace(/\s+/g,''):'';
     if(b.receivedAmount!==PRICE||!/^[A-Z0-9-]{8,100}$/.test(reference))return err('Verifica el monto exacto y una clave de rastreo válida.',400);
     hash=await digest('htf-transfer-v1:'+reference);
    }
    const ok=await d.rpc('htf_transfer_review',{p_order:b.orderId,p_mode:c.mode,p_owner:u,p_action:b.action,p_hash:hash,p_months:c.duration});
    if(!ok)return err('No se pudo conciliar. Verifica referencia, estado o folio duplicado.',409);
    return json({reviewed:true});
   }
  }
  return err('No disponible.',404);
 }catch{return err('Servicio temporalmente no disponible. Intenta más tarde.',503);}
 }};}
export default makeTransferWorker();
