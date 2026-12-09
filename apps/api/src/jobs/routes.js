import {pool} from '@crm/database';
import {authorize} from '../auth/session.js';
import {transaction,writeAudit} from '../audit.js';
import {badRequest,conflict,notFound} from '../http-error.js';

const admins=authorize('admin');
const statuses=['pending','running','completed','failed','cancelled'];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Payload e erros internos podem conter dados pessoais; não fazem parte da consulta operacional.
const columns=`id,type,status,priority,run_at AS "runAt",attempts,max_attempts AS "maxAttempts",
  locked_at AS "lockedAt",completed_at AS "completedAt",created_at AS "createdAt",updated_at AS "updatedAt"`;

export async function registerJobRoutes(app){
  app.get('/v1/jobs',{preHandler:admins},async request=>{
    const {status,limit='50',offset='0'}=request.query;
    if(status!==undefined&&!statuses.includes(status))throw badRequest('Estado de tarefa inválido.');
    if(!/^\d+$/.test(String(limit))||!/^\d+$/.test(String(offset)))throw badRequest('Paginação inválida.');
    const size=Number(limit),skip=Number(offset);
    if(!Number.isSafeInteger(size)||size<1||size>200||!Number.isSafeInteger(skip)||skip>1_000_000)throw badRequest('Paginação inválida.');
    const {rows}=await pool.query(`SELECT ${columns} FROM jobs WHERE ($1::text IS NULL OR status=$1)
      ORDER BY created_at DESC,id LIMIT $2 OFFSET $3`,[status??null,size,skip]);
    return {items:rows};
  });

  for(const action of ['cancel','retry']){
    app.post(`/v1/jobs/:id/${action}`,{preHandler:admins},async request=>{
      const jobId=request.params.id;
      if(!uuid.test(jobId))throw notFound('Tarefa não encontrada.');
      return transaction(pool,async db=>{
        const {rows:[job]}=await db.query('SELECT id,type,status,attempts,max_attempts,payload FROM jobs WHERE id=$1 FOR UPDATE',[jobId]);
        if(!job)throw notFound('Tarefa não encontrada.');
        const cancelling=action==='cancel';
        if(job.type==='campaign.generate'){
          if(cancelling)throw conflict('Cancele pela campanha para atualizar também os destinatários.');
          const {rows:[campaign]}=await db.query('SELECT status FROM campaigns WHERE id=$1',[job.payload.campaignId]);
          if(!campaign||campaign.status==='cancelled')throw conflict('A campanha foi cancelada ou não está disponível.');
        }
        if(cancelling&&!['pending','running'].includes(job.status))throw conflict('Somente tarefas pendentes ou em execução podem ser canceladas.');
        if(!cancelling&&!['failed','cancelled'].includes(job.status))throw conflict('Somente tarefas com falha ou canceladas podem ser retomadas.');
        // Mantém o total de tentativas; se o limite acabou, libera uma tentativa manual.
        const {rows:[updated]}=await db.query(`UPDATE jobs SET status=$2,locked_at=NULL,locked_by=NULL,lock_token=NULL,
          completed_at=NULL,updated_at=now(),
          run_at=CASE WHEN $2='pending' THEN now() ELSE run_at END,
          max_attempts=CASE WHEN $2='pending' THEN GREATEST(max_attempts,attempts+1) ELSE max_attempts END
          WHERE id=$1 RETURNING ${columns}`,[jobId,cancelling?'cancelled':'pending']);
        await writeAudit(db,request,{action:cancelling?'job.cancelled':'job.retried',entityType:'job',entityId:jobId,
          details:{type:job.type,from:job.status,to:updated.status,attempts:job.attempts}});
        return updated;
      });
    });
  }
}
