import pg from 'pg';
let pool;
export function reserveCoachQuota(hash) {
  if (!pool) {
    const url=new URL(process.env.COACH_DATABASE_URL || process.env.COACH_POSTGRES_URL);
    if (!['postgres:','postgresql:'].includes(url.protocol)) {
      throw new Error('TLS database connection required');
    }
    // Never inherit a weaker mode from the hosting integration.
    url.searchParams.set('sslmode','verify-full');
    pool=new pg.Pool({connectionString:url.toString(),
      max:3, connectionTimeoutMillis:4000, idleTimeoutMillis:10000,
      statement_timeout:5000, query_timeout:6000, allowExitOnIdle:true});
    pool.on('error',()=>{}); // do not leak connection details or request data
  }
  return pool.query('SELECT coach_reserve($1::text) AS allowed',[hash])
    .then(result=>result.rows[0]?.allowed===true);
}
