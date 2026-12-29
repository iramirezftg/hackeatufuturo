import {getPortalConfig,portalJson} from './config.js';
import {getCoachConfig,digest} from '../coach/handler.js';
import {validScenario} from '../coach/options.js';
import {createGemini,CoachError} from '../coach/provider.js';
import {reserveCoachQuota} from '../coach/database.js';
const error=(message,status)=>portalJson({error:message},status);
const unavailable=()=>error('El Coach no está disponible. No se generó una respuesta.',503);
export function makeStudentCoach({env=process.env,fetchImpl=fetch,reserve=reserveCoachQuota,generate}={}){
 return async request=>{
   if(request.method!=='POST')return error('Método no permitido.',405);
   const portal=getPortalConfig(env), coach=getCoachConfig(env);
   if(!portal.enabled || !coach.enabled)return unavailable();
   const auth=request.headers.get('authorization')||'';
   if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth)||auth.length>8192)return error('Inicia sesión nuevamente.',401);
   if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return error('Se requiere JSON.',415);
   if(Number(request.headers.get('content-length'))>2048)return error('Solicitud demasiado grande.',413);
   let input;
   try{const raw=await request.text();if(Buffer.byteLength(raw)>2048)return error('Solicitud demasiado grande.',413);input=JSON.parse(raw);}
   catch{return error('JSON inválido.',400);}
   if(!validScenario(input))return error('Caso ficticio y consentimiento requeridos.',400);
   // Identity and RLS must be verified by the configured Supabase project; no decoded JWT claims are trusted.
   const headers={apikey:portal.publishableKey,Authorization:auth};
   try{
     const userResponse=await fetchImpl(portal.url+'/auth/v1/user',{headers,redirect:'error',signal:AbortSignal.timeout(5000)});
     if([401,403].includes(userResponse.status))return error('Inicia sesión nuevamente.',401);
     if(!userResponse.ok)return unavailable();
     const user=await userResponse.json();
     if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(user?.id||'')||user.is_anonymous||!user.email_confirmed_at)return error('Inicia sesión nuevamente.',401);
     const members=await fetchImpl(portal.url+'/rest/v1/portal_members?select=user_id,active,adult_confirmed&user_id=eq.'+user.id,{headers,redirect:'error',signal:AbortSignal.timeout(5000)});
     if(!members.ok)return unavailable();
     const rows=await members.json();
     if(!Array.isArray(rows)||!rows.some(x=>x.user_id===user.id&&x.active===true&&x.adult_confirmed===true))return error('La cuenta no tiene acceso al piloto de adultos.',403);
     if(!await reserve(digest('student:'+user.id)))return error('Límite del piloto alcanzado.',429);
     const response=await (generate||createGemini({apiKey:coach.apiKey,model:coach.model,fetchImpl}))(input);
     if(typeof response!=='string'||!response.trim())return unavailable();
     return portalJson({response:response.trim(),source:'ai'});
   }catch(e){return e instanceof CoachError?error(e.message,e.status):unavailable();}
 };
}
