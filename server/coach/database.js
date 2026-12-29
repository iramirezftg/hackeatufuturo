// Use Supabase's HTTPS Data API; the isolated database owns the atomic quota.
export function getQuotaConfig(env=process.env) {
  const ref=env.COACH_SUPABASE_PROJECT_REF||'';
  const url=env.COACH_SUPABASE_URL||'';
  const key=env.COACH_SUPABASE_SECRET_KEY||'';
  if (!/^[a-z0-9]{20}$/.test(ref) || url.replace(/\/$/,'')!==`https://${ref}.supabase.co`
      || !key.startsWith('sb_secret_')) return null;
  return {url:`https://${ref}.supabase.co/rest/v1/rpc/coach_reserve`,key};
}
export function makeQuotaReservation({env=process.env,fetchImpl=fetch,report=console.warn}={}) {
  return async hash=>{
    const config=getQuotaConfig(env);
    if (!config || !/^[a-f0-9]{64}$/.test(hash)) throw new Error('quota configuration or hash invalid');
    try {
      const response=await fetchImpl(config.url,{
        method:'POST', headers:{'Content-Type':'application/json','apikey':config.key},
        body:JSON.stringify({p_hash:hash}),redirect:'error',signal:AbortSignal.timeout(6000)
      });
      if (!response.ok) {
        report('coach_quota_http_status',Number(response.status));
        throw new Error('quota unavailable');
      }
      const allowed=await response.json();
      if (typeof allowed!=='boolean') throw new Error('quota response invalid');
      return allowed;
    } catch {
      report('coach_quota_unavailable');
      throw new Error('quota unavailable');
    }
  };
}
export const reserveCoachQuota=makeQuotaReservation();
