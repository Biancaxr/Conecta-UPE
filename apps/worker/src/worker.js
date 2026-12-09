import {closeDatabase,pool} from '@crm/database';
import {processNext} from './process-next.js';
import {generateCampaign} from './campaigns.js';
import {scanInstitution} from './institution.js';
import {dispatchMail} from '@crm/database/mail';

const workerId=process.env.WORKER_ID||`worker-${process.pid}`;
const pollInterval=Math.max(250,Number(process.env.WORKER_POLL_MS||2000));
const leaseMs=Number(process.env.WORKER_LEASE_MS||300_000);
if(!Number.isInteger(leaseMs)||leaseMs<1000)throw new Error('WORKER_LEASE_MS must be an integer >= 1000');
let stopping=false;

const handlers={
  'mail.dispatch':dispatchMail,
  'institution.scan':scanInstitution,
  'campaign.generate':generateCampaign,
  async 'system.noop'(job){
    console.info(JSON.stringify({level:'info',message:'noop job processed',jobId:job.id}));
  },
  async 'auth.cleanup'(_job,{signal}){
    signal.throwIfAborted();
    await pool.query("DELETE FROM user_sessions WHERE expires_at<now()-interval '7 days' OR revoked_at<now()-interval '7 days'");
    signal.throwIfAborted();
    await pool.query("DELETE FROM auth_login_attempts WHERE window_started<now()-interval '1 day'");
    signal.throwIfAborted();
    await pool.query(`
      INSERT INTO jobs(type,payload,run_at,idempotency_key)
      VALUES('auth.cleanup','{}'::jsonb,now()+interval '1 day','auth.cleanup.'||to_char(now()+interval '1 day','YYYY-MM-DD'))
      ON CONFLICT(idempotency_key) DO NOTHING
    `);
  }
};

async function run(){
  await pool.query('SELECT 1');
  console.info(JSON.stringify({level:'info',message:'worker started',workerId}));
  while(!stopping){
    try{
      const processed=await processNext({workerId,handlers,leaseMs});
      if(!processed)await new Promise(resolve=>setTimeout(resolve,pollInterval));
    }catch(error){
      console.error(JSON.stringify({level:'error',message:'worker loop failed',error:error.message}));
      await new Promise(resolve=>setTimeout(resolve,pollInterval));
    }
  }
}

function shutdown(signal){
  if(stopping)return;
  stopping=true;
  console.info(JSON.stringify({level:'info',message:'worker stopping',signal,workerId}));
}
process.once('SIGINT',()=>shutdown('SIGINT'));
process.once('SIGTERM',()=>shutdown('SIGTERM'));

try{
  await run();
}finally{
  // Termina o handler e a renovação da reserva antes de fechar as conexões.
  await closeDatabase();
}
