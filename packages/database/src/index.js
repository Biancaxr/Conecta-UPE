import pg from 'pg';

const {Pool}=pg;
const connectionString=process.env.DATABASE_URL;
if(!connectionString&&!process.env.PGHOST)throw new Error('DATABASE_URL or PostgreSQL PG* variables are required');

export const pool=new Pool({
  ...(connectionString?{connectionString}:{}),
  max:Number(process.env.DB_POOL_SIZE||10),
  idleTimeoutMillis:30_000,
  connectionTimeoutMillis:5_000,
  application_name:process.env.DB_APPLICATION_NAME||'upe-conecta'
});

pool.on('error',error=>console.error(JSON.stringify({level:'error',message:'idle database client error',error:error.message})));

export async function closeDatabase(){
  await pool.end();
}

export async function recoverStaleJobs(leaseMs=300_000){
  if(!Number.isInteger(leaseMs)||leaseMs<1000)throw new Error('Invalid job lease duration');
  const {rowCount}=await pool.query(`
    WITH stale AS (
      SELECT id FROM jobs
      WHERE status='running' AND locked_at<now()-($1*interval '1 millisecond')
      FOR UPDATE SKIP LOCKED
    )
    UPDATE jobs j
    SET status=CASE WHEN attempts>=max_attempts THEN 'failed' ELSE 'pending' END,
        run_at=now(), locked_at=NULL, locked_by=NULL, lock_token=NULL,
        last_error='Worker lease expired', updated_at=now()
    FROM stale WHERE j.id=stale.id
  `,[leaseMs]);
  return rowCount;
}

export async function reserveJob(workerId){
  const {rows}=await pool.query(`
    WITH candidate AS (
      SELECT id
      FROM jobs
      WHERE status='pending' AND run_at<=now() AND attempts<max_attempts
      ORDER BY priority DESC, run_at, created_at
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    UPDATE jobs AS job
    SET status='running', locked_at=now(), locked_by=$1, lock_token=gen_random_uuid(), attempts=attempts+1, updated_at=now()
    FROM candidate
    WHERE job.id=candidate.id
    RETURNING job.*
  `,[workerId]);
  return rows[0]||null;
}

export async function renewJobLease(id,workerId,lockToken){
  const {rowCount}=await pool.query(`
    UPDATE jobs SET locked_at=now(), updated_at=now()
    WHERE id=$1 AND status='running' AND locked_by=$2 AND lock_token=$3
  `,[id,workerId,lockToken]);
  return rowCount===1;
}

export async function completeJob(id,workerId,lockToken){
  const {rowCount}=await pool.query(`
    UPDATE jobs SET status='completed', completed_at=now(), locked_at=NULL, locked_by=NULL, lock_token=NULL, updated_at=now()
    WHERE id=$1 AND status='running' AND locked_by=$2 AND lock_token=$3
  `,[id,workerId,lockToken]);
  return rowCount===1;
}

export async function failJob(id,workerId,error,lockToken){
  const {rowCount}=await pool.query(`
    UPDATE jobs
    SET status=CASE WHEN attempts>=max_attempts THEN 'failed' ELSE 'pending' END,
        run_at=CASE WHEN attempts>=max_attempts THEN run_at ELSE now()+LEAST(interval '1 hour', interval '15 seconds'*power(2,LEAST(attempts,8))) END,
        last_error=$3, locked_at=NULL, locked_by=NULL, lock_token=NULL, updated_at=now()
    WHERE id=$1 AND status='running' AND locked_by=$2 AND lock_token=$4
  `,[id,workerId,String(error?.stack||error).slice(0,8000),lockToken]);
  return rowCount===1;
}
