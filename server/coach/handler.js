import { createHash, timingSafeEqual } from 'node:crypto';
import { createGemini, CoachError } from './provider.js';
import { getQuotaConfig } from './database.js';
import { validScenario } from './options.js';

const json = (body,status=200,extra={}) => Response.json(body,{
  status, headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff', ...extra}
});
const fail = (error,status,extra) => json({error},status,extra);
export const digest = value => createHash('sha256').update(value).digest('hex');

export function getCoachConfig(env=process.env) {
  const hashes=(env.COACH_INVITE_HASHES||'').split(',').map(s=>s.trim()).filter(Boolean);
  const model=env.GEMINI_MODEL||'';
  return {
    enabled:env.COACH_ENABLED==='true' && (!env.VERCEL_ENV || (env.VERCEL_ENV==='preview' && env.VERCEL_GIT_COMMIT_REF==='feat/coach-private-pilot')) && hashes.length>0 && hashes.length<=20
      && hashes.every(h=>/^[a-f0-9]{64}$/.test(h)) && Boolean(getQuotaConfig(env))
      && Boolean(env.GEMINI_API_KEY) && /^gemini-[a-z0-9][a-z0-9.-]{1,72}$/.test(model),
    hashes,
    model, apiKey:env.GEMINI_API_KEY
  };
}
export function makeCoachHandler({ env=process.env, reserve, generate, fetchImpl }={}) {
  return async function handle(request) {
    const config=getCoachConfig(env);
    if (request.method==='GET') return json({enabled:config.enabled});
    if (request.method!=='POST') return fail('Método no permitido.',405,{Allow:'GET, POST'});
    if (!config.enabled) return fail('Piloto no habilitado.',503);

    const header=request.headers.get('authorization')||'';
    const match=header.match(/^Bearer ([A-Za-z0-9_-]{43})$/);
    const hash=match?digest(match[1]):'0'.repeat(64);
    let authorized=false;
    for (const candidate of config.hashes) {
      authorized=timingSafeEqual(Buffer.from(hash,'hex'),Buffer.from(candidate,'hex')) || authorized;
    }
    if (!match || !authorized) return fail('Invitación requerida o inválida.',401,{'WWW-Authenticate':'Bearer'});
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')
      return fail('Se requiere JSON.',415);
    if (Number(request.headers.get('content-length'))>2048) return fail('Solicitud demasiado grande.',413);
    let input;
    try {
      const raw=await request.text();
      if (Buffer.byteLength(raw,'utf8')>2048) return fail('Solicitud demasiado grande.',413);
      input=JSON.parse(raw);
    } catch { return fail('JSON inválido.',400); }
    if (!validScenario(input)) return fail('Selecciona un escenario válido y acepta las condiciones del piloto.',400);

    try {
      if (typeof reserve!=='function') throw new Error('No quota backend');
      if (!await reserve(hash)) return fail('Límite de consultas del piloto alcanzado.',429);
      const reply=await (generate || createGemini({ apiKey:config.apiKey, model:config.model, fetchImpl }))(input);
      if (typeof reply!=='string' || !reply.trim()) throw new Error('Empty response');
      return json({response:reply.trim(),source:'ai'});
    } catch(error) {
      return error instanceof CoachError
        ? fail(error.message,error.status)
        : fail('El Coach no está disponible ahora. No se generó una respuesta.',503);
    }
  };
}
