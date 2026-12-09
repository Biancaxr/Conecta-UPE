import assert from 'node:assert/strict';
import {after,beforeEach,test} from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import {pool,reserveJob,completeJob,failJob,recoverStaleJobs,renewJobLease} from '@crm/database';
import {processNext} from '../../worker/src/process-next.js';
import {closeAll,createUser,getApp,loginAs,resetDatabase} from './helpers.js';

beforeEach(async()=>{
  await getApp();
  await resetDatabase();
  await pool.query('TRUNCATE jobs');
});
after(closeAll);

const silent={warn(){},error(){}};
async function enqueue({type='system.noop',maxAttempts=5,runAt=null,payload={}}={}){
  // A reserva usa o relógio do PostgreSQL; não depende da sincronização Windows/VM Docker.
  const {rows:[job]}=await pool.query('INSERT INTO jobs(type,max_attempts,run_at,payload) VALUES($1,$2,COALESCE($3,now()),$4) RETURNING *',[type,maxAttempts,runAt,payload]);
  return job;
}
async function load(id){
  const {rows:[job]}=await pool.query('SELECT * FROM jobs WHERE id=$1',[id]);
  return job;
}
async function expire(id){
  await pool.query("UPDATE jobs SET locked_at=now()-interval '10 minutes' WHERE id=$1",[id]);
}

test('reservas concorrentes são exclusivas e respeitam o agendamento',async()=>{
  const first=await enqueue();
  const future=await enqueue({runAt:new Date(Date.now()+60_000)});
  const claimed=await Promise.all(Array.from({length:6},(_,i)=>reserveJob(`w-${i}`)));
  assert.equal(claimed.filter(Boolean).length,1);
  assert.equal(claimed.find(Boolean).id,first.id);
  assert.equal((await load(first.id)).attempts,1);
  assert.equal((await load(future.id)).status,'pending');
});

test('recupera reserva expirada e rejeita resultado antigo mesmo com o mesmo WORKER_ID',async()=>{
  const job=await enqueue();
  const old=await reserveJob('same-worker');
  await expire(job.id);
  const counts=await Promise.all([recoverStaleJobs(),recoverStaleJobs()]);
  assert.equal(counts.reduce((a,b)=>a+b,0),1);
  const current=await reserveJob('same-worker');
  assert.notEqual(old.lock_token,current.lock_token);
  assert.equal(current.attempts,2);
  assert.equal(await renewJobLease(job.id,'same-worker',old.lock_token),false);
  assert.equal(await completeJob(job.id,'same-worker',old.lock_token),false);
  assert.equal(await failJob(job.id,'same-worker',new Error('late'),old.lock_token),false);
  assert.equal((await load(job.id)).status,'running');
  assert.equal(await completeJob(job.id,'same-worker',current.lock_token),true);
  assert.equal((await load(job.id)).lock_token,null);
});

test('recuperação preserva reservas recentes e encerra tarefas que esgotaram as tentativas',async()=>{
  const exhausted=await enqueue({maxAttempts:1});
  await reserveJob('one');
  const recent=await enqueue();
  await reserveJob('two');
  await expire(exhausted.id);
  assert.equal(await recoverStaleJobs(),1);
  const failed=await load(exhausted.id);
  assert.equal(failed.status,'failed');
  assert.equal(failed.last_error,'Worker lease expired');
  assert.equal(failed.locked_by,null);
  assert.equal((await load(recent.id)).status,'running');
  assert.equal(await reserveJob('three'),null);
});

test('falha aplica backoff e limite de tentativas, conclusão libera a reserva',async()=>{
  const job=await enqueue({maxAttempts:2});
  let reserved=await reserveJob('worker');
  assert.equal(await failJob(job.id,'other',new Error('wrong worker'),reserved.lock_token),false);
  assert.equal(await failJob(job.id,'worker',new Error('temporary'),reserved.lock_token),true);
  let stored=await load(job.id);
  assert.equal(stored.status,'pending');
  assert.ok(stored.run_at.getTime()>Date.now()+20_000);
  assert.equal(await reserveJob('worker'),null);
  await pool.query('UPDATE jobs SET run_at=now() WHERE id=$1',[job.id]);
  reserved=await reserveJob('worker');
  await failJob(job.id,'worker',new Error('again'),reserved.lock_token);
  stored=await load(job.id);
  assert.equal(stored.status,'failed');
  assert.equal(stored.attempts,2);
  assert.equal(stored.lock_token,null);
});

test('rotas de operação exigem sessão, senha definitiva e administrador',async()=>{
  const app=await getApp();
  const job=await enqueue();
  for(const [method,url] of [['GET','/v1/jobs'],['POST',`/v1/jobs/${job.id}/cancel`],['POST',`/v1/jobs/${job.id}/retry`]]){
    assert.equal((await app.inject({method,url})).statusCode,401);
  }
  for(const [role,mustChange] of [['viewer',false],['manager',false],['admin',true]]){
    const email=`${role}-${mustChange}@upe.br`;
    await createUser({email,role,mustChange});
    const call=await loginAs(email);
    assert.equal((await call('GET','/v1/jobs')).statusCode,403);
    assert.equal((await call('POST',`/v1/jobs/${job.id}/cancel`)).statusCode,403);
    assert.equal((await call('POST',`/v1/jobs/${job.id}/retry`)).statusCode,403);
  }
});

test('consulta filtra e pagina sem expor payload, erro interno ou token de reserva',async()=>{
  await createUser();
  const admin=await loginAs('admin@upe.br');
  await enqueue({payload:{email:'private@example.com'}});
  const running=await enqueue();
  await reserveJob('worker');
  await pool.query("UPDATE jobs SET last_error='private internal error' WHERE id=$1",[running.id]);
  const response=await admin('GET','/v1/jobs?limit=1&offset=0');
  assert.equal(response.statusCode,200);
  assert.equal(response.json().items.length,1);
  for(const key of ['payload','last_error','lastError','locked_by','lock_token','idempotency_key'])assert.equal(key in response.json().items[0],false);
  assert.equal((await admin('GET','/v1/jobs?status=running')).json().items.length,1);
  assert.equal((await admin('GET','/v1/jobs?limit=1&offset=1')).json().items.length,1);
  for(const query of ['status=invalid','limit=0','limit=201','limit=1.5','offset=-1','offset=999999999999999999999']){
    assert.equal((await admin('GET',`/v1/jobs?${query}`)).statusCode,400,query);
  }
});

test('cancelamento e retomada são atômicos, auditados e preservam idempotência e tentativas',async()=>{
  const user=await createUser();
  const admin=await loginAs('admin@upe.br');
  const job=await enqueue({maxAttempts:1});
  await pool.query("UPDATE jobs SET idempotency_key='unique-operation' WHERE id=$1",[job.id]);
  const old=await reserveJob('worker');
  const responses=await Promise.all([admin('POST',`/v1/jobs/${job.id}/cancel`),admin('POST',`/v1/jobs/${job.id}/cancel`)]);
  assert.deepEqual(responses.map(r=>r.statusCode).sort(),[200,409]);
  assert.equal(await completeJob(job.id,'worker',old.lock_token),false);
  assert.equal(await failJob(job.id,'worker',new Error('late'),old.lock_token),false);
  const retried=await admin('POST',`/v1/jobs/${job.id}/retry`);
  assert.equal(retried.statusCode,200);
  assert.equal(retried.json().attempts,1);
  assert.equal(retried.json().maxAttempts,2);
  assert.equal((await admin('POST',`/v1/jobs/${job.id}/retry`)).statusCode,409);
  const current=await reserveJob('worker');
  assert.equal(current.id,job.id);
  assert.equal(current.idempotency_key,'unique-operation');
  await completeJob(job.id,'worker',current.lock_token);
  for(const action of ['cancel','retry'])assert.equal((await admin('POST',`/v1/jobs/${job.id}/${action}`)).statusCode,409);
  assert.equal((await admin('POST','/v1/jobs/invalid/cancel')).statusCode,404);
  assert.equal((await admin('POST','/v1/jobs/00000000-0000-0000-0000-000000000000/retry')).statusCode,404);
  const {rows}=await pool.query("SELECT action,actor_id,details FROM audit_log WHERE entity_type='job' ORDER BY id");
  assert.deepEqual(rows.map(r=>r.action),['job.cancelled','job.retried']);
  assert.ok(rows.every(r=>r.actor_id===user.id));
  assert.equal(rows[0].details.from,'running');
  assert.equal(rows[1].details.attempts,1);
});

test('administrador pode retomar falha e cancelar tarefa ainda pendente',async()=>{
  await createUser();
  const admin=await loginAs('admin@upe.br');
  const job=await enqueue({maxAttempts:1});
  await processNext({workerId:'w',handlers:{},logger:silent});
  assert.equal((await load(job.id)).status,'failed');
  assert.equal((await admin('POST',`/v1/jobs/${job.id}/retry`)).statusCode,200);
  assert.equal((await admin('POST',`/v1/jobs/${job.id}/cancel`)).statusCode,200);
  assert.equal(await reserveJob('worker'),null);
});

test('worker renova uma execução longa para que outro worker não a recupere',async()=>{
  const job=await enqueue({type:'test.slow'});
  await processNext({workerId:'w',leaseMs:1000,logger:silent,handlers:{
    async 'test.slow'(_job,{signal}){
      await delay(1600);
      signal.throwIfAborted();
      assert.equal(await recoverStaleJobs(1000),0);
      assert.equal(await reserveJob('other'),null);
    }
  }});
  assert.equal((await load(job.id)).status,'completed');
  assert.equal((await load(job.id)).attempts,1);
});

test('worker sinaliza cancelamento durante o handler e não altera o estado cancelado',async()=>{
  await createUser();
  const admin=await loginAs('admin@upe.br');
  const job=await enqueue({type:'test.cancel'});
  let observed=false;
  await processNext({workerId:'w',leaseMs:1000,logger:silent,handlers:{
    async 'test.cancel'(_job,{signal}){
      assert.equal((await admin('POST',`/v1/jobs/${job.id}/cancel`)).statusCode,200);
      await assert.rejects(delay(3000,undefined,{signal}),{name:'AbortError'});
      observed=signal.aborted;
    }
  }});
  assert.equal(observed,true);
  assert.equal((await load(job.id)).status,'cancelled');
  assert.equal((await load(job.id)).locked_at,null);
});
