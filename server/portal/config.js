export function getPortalConfig(env=process.env){
  const ref=env.COACH_SUPABASE_PROJECT_REF || '';
  const url=env.COACH_SUPABASE_URL || '';
  const publishableKey=env.COACH_SUPABASE_PUBLISHABLE_KEY || '';
  const enabled=env.PORTAL_ENABLED==='true' && env.VERCEL_ENV==='preview' &&
    env.VERCEL_GIT_COMMIT_REF==='feat/coach-private-pilot' && /^[a-z0-9]{20}$/.test(ref) &&
    url.replace(/\/$/,'')===`https://${ref}.supabase.co` && publishableKey.startsWith('sb_publishable_');
  return enabled ? {enabled:true,url:`https://${ref}.supabase.co`,publishableKey} : {enabled:false};
}
export const portalJson=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export const portalConfigHandler=(request,env=process.env)=>request.method==='GET'
  ? portalJson(getPortalConfig(env)) : portalJson({error:'Método no permitido.'},405);
