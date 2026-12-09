import {completeJob,failJob,recoverStaleJobs,renewJobLease,reserveJob} from '@crm/database';

/** Os handlers recebem um sinal cooperativo e devem preservar a idempotência dos efeitos. */
export async function processNext({workerId,handlers,leaseMs=300_000,logger=console}){
  await recoverStaleJobs(leaseMs);
  const job=await reserveJob(workerId);
  if(!job)return false;
  const controller=new AbortController();
  let timer;
  let renewal=Promise.resolve();
  let finished=false;
  const schedule=()=>{
    timer=setTimeout(()=>{
      renewal=(async()=>{
        try{
          if(!await renewJobLease(job.id,workerId,job.lock_token))controller.abort(new Error('Job lease lost'));
        }catch(error){
          controller.abort(error);
        }
        if(!finished&&!controller.signal.aborted)schedule();
      })();
    },Math.floor(leaseMs/3));
  };
  schedule();
  let failure;
  try{
    const handler=Object.hasOwn(handlers,job.type)&&handlers[job.type];
    if(typeof handler!=='function')throw new Error(`Unknown job type: ${job.type}`);
    await handler(job,{signal:controller.signal});
  }catch(error){
    failure=error instanceof Error?error:new Error(String(error));
  }finally{
    finished=true;
    clearTimeout(timer);
    await renewal;
  }
  if(controller.signal.aborted){
    logger.warn(JSON.stringify({level:'warn',message:'job lease lost',jobId:job.id}));
  }else if(failure){
    await failJob(job.id,workerId,failure,job.lock_token);
    logger.error(JSON.stringify({level:'error',message:'job failed',jobId:job.id}));
  }else{
    await completeJob(job.id,workerId,job.lock_token);
  }
  return true;
}
