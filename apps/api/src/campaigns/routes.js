import {pool} from '@crm/database';
import {authorize} from '../auth/session.js';
import {transaction,writeAudit} from '../audit.js';
import {badRequest,conflict,notFound} from '../http-error.js';
import {campaignFilters,campaignStatuses,cleanCampaign,personalize,recipients,uuid} from './rules.js';
import {validDate} from '../people/rules.js';
import {defaultUnit,requireUnit} from '../institution/access.js';
import {authorizeAudience} from './audience.js';

const readers=authorize('admin','manager','viewer');
const editors=authorize('admin','manager');
const admins=authorize('admin');
const columns=`c.*,to_char(c.scheduled_at AT TIME ZONE 'America/Sao_Paulo','YYYY-MM-DD') AS date,
  (SELECT count(*)::int FROM campaign_recipients WHERE campaign_id=c.id) AS "recipientCount",
  (SELECT count(*)::int FROM campaign_recipients WHERE campaign_id=c.id AND status='generated') AS "generatedCount"`;
function out(c){
  return {id:c.id,title:c.title,subject:c.subject,body:c.body,template:c.template_key,channel:'E-mail',status:campaignStatuses[c.status],
    ...c.filters,date:c.date||'',scheduledAt:c.scheduled_at,approvedAt:c.approved_at,approvedBy:c.approved_by,createdAt:c.created_at,
    recipientCount:c.recipientCount,generatedCount:c.generatedCount,unitId:c.unit_id||defaultUnit,opportunityId:c.opportunity_id,segmentId:c.segment_id};
}
function id(request){
  if(!uuid.test(request.params.id))throw notFound('Campanha não encontrada.');
  return request.params.id;
}
async function load(db,campaignId,request){
  const {rows:[c]}=await db.query(`SELECT ${columns} FROM campaigns c WHERE c.id=$1 AND archived_at IS NULL`,[campaignId]);
  if(!c)throw notFound('Campanha não encontrada.');
  await requireUnit(request,c.unit_id||defaultUnit,db);
  return out(c);
}

export async function registerCampaignRoutes(app){
  app.get('/v1/campaigns',{preHandler:readers},async request=>{
    const {rows}=await pool.query(`SELECT ${columns} FROM campaigns c WHERE archived_at IS NULL
      AND (c.unit_id IS NULL OR c.unit_id=$3::uuid OR $1::boolean OR EXISTS(SELECT 1 FROM unit_access a WHERE a.unit_id=c.unit_id AND a.user_id=$2))
      ORDER BY created_at DESC,id LIMIT 2000`,[request.user.role==='admin',request.user.id,defaultUnit]);
    return {items:rows.map(out),deliveryMode:'internal_outbox'};
  });
  app.get('/v1/campaigns/:id',{preHandler:readers},request=>load(pool,id(request),request));
  app.post('/v1/campaigns/preview',{preHandler:editors},async request=>{
    const c=cleanCampaign(request.body);
    await authorizeAudience(pool,request,c);
    const result=await recipients(pool,campaignFilters(c));
    return {...result,items:result.items.map(p=>({...p,subject:personalize(c.subject,p.name),body:personalize(c.body,p.name)}))};
  });
  app.post('/v1/campaigns',{preHandler:editors},async(request,reply)=>{
    const c=cleanCampaign(request.body);
    await authorizeAudience(pool,request,c);
    const unitId=await requireUnit(request,request.body?.unitId);
    const campaignId=await transaction(pool,async db=>{
      const {rows:[created]}=await db.query(`INSERT INTO campaigns(title,subject,body,template_key,channel,filters,created_by,unit_id)
        VALUES($1,$2,$3,$4,'email',$5,$6,$7) RETURNING id`,[c.title,c.subject,c.body,c.template,campaignFilters(c),request.user.id,unitId]);
      await writeAudit(db,request,{action:'campaign.created',entityType:'campaign',entityId:created.id,details:{title:c.title}});
      return created.id;
    });
    reply.code(201);
    return load(pool,campaignId,request);
  });
  app.put('/v1/campaigns/:id',{preHandler:editors},async request=>{
    const campaignId=id(request),c=cleanCampaign(request.body);
    await authorizeAudience(pool,request,c);
    await transaction(pool,async db=>{
      const {rows:[old]}=await db.query('SELECT status,unit_id,filters FROM campaigns WHERE id=$1 AND archived_at IS NULL FOR UPDATE',[campaignId]);
      if(!old)throw notFound('Campanha não encontrada.');
      await requireUnit(request,old.unit_id||defaultUnit,db);
      if(old.status!=='draft')throw conflict('Somente rascunhos podem ser editados.');
      if(old.filters?.audiences&&c.audiences===undefined)throw badRequest('Este aviso usa múltiplos vínculos. Edite pela tela Avisos por e-mail.');
      await db.query(`UPDATE campaigns SET title=$2,subject=$3,body=$4,template_key=$5,filters=$6,updated_at=now() WHERE id=$1`,
        [campaignId,c.title,c.subject,c.body,c.template,campaignFilters(c)]);
      await writeAudit(db,request,{action:'campaign.updated',entityType:'campaign',entityId:campaignId,details:{title:c.title}});
    });
    return load(pool,campaignId,request);
  });
  // Programar é a aprovação: só o administrador materializa o público e libera a execução.
  app.post('/v1/campaigns/:id/schedule',{preHandler:admins},async request=>{
    const campaignId=id(request),value=request.body?.scheduledAt;
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value))throw badRequest('Informe data e horário com fuso.');
    const date=new Date(value);
    if(!validDate(value.slice(0,10))||!Number.isFinite(date.getTime())||date.getTime()<Date.now()-1000)throw badRequest('Escolha uma data atual ou futura para programar.');
    await transaction(pool,async db=>{
      const {rows:[c]}=await db.query('SELECT * FROM campaigns WHERE id=$1 AND archived_at IS NULL FOR UPDATE',[campaignId]);
      if(!c)throw notFound('Campanha não encontrada.');
      await requireUnit(request,c.unit_id||defaultUnit,db);
      if(c.status!=='draft')throw conflict('Somente rascunhos podem ser aprovados e programados.');
      if(c.channel!=='email')throw badRequest('Canal fora do piloto.');
      await authorizeAudience(db,request,c.filters);
      const audience=await recipients(db,c.filters,5001);
      if(c.filters.audiences&&request.body?.audienceFingerprint!==audience.fingerprint)throw conflict('O público mudou. Atualize a prévia e confirme novamente.');
      if(!audience.total)throw badRequest('Ajuste o público: não há destinatários elegíveis para programar.');
      if(audience.total>5000)throw badRequest('Divida a campanha em públicos de até 5.000 destinatários.');
      const snapshot=audience.items.map(p=>({person_id:p.id,destination:p.destination,person_name:p.name,
        subject:personalize(c.subject,p.name),body:personalize(c.body,p.name)}));
      await db.query(`INSERT INTO campaign_recipients(campaign_id,person_id,destination,person_name,subject,body)
        SELECT $1,p.person_id,p.destination,p.person_name,p.subject,p.body
        FROM jsonb_to_recordset($2::jsonb) AS p(person_id uuid,destination text,person_name text,subject text,body text)
        ON CONFLICT(campaign_id,destination) DO NOTHING`,[campaignId,JSON.stringify(snapshot)]);
      await db.query(`UPDATE campaigns SET status='scheduled',scheduled_at=$2,approved_at=now(),approved_by=$3,updated_at=now() WHERE id=$1`,[campaignId,date,request.user.id]);
      await db.query(`INSERT INTO jobs(type,payload,run_at,idempotency_key) VALUES('campaign.generate',$1,$2,$3)`,[{campaignId},date,`campaign.generate.${campaignId}`]);
      await writeAudit(db,request,{action:'campaign.scheduled',entityType:'campaign',entityId:campaignId,
        details:{title:c.title,recipients:audience.total,scheduledAt:date.toISOString(),deliveryMode:'internal_outbox'}});
    });
    return load(pool,campaignId,request);
  });
  app.post('/v1/campaigns/:id/cancel',{preHandler:admins},async request=>{
    const campaignId=id(request);
    await transaction(pool,async db=>{
      const {rows:[c]}=await db.query('SELECT status,unit_id FROM campaigns WHERE id=$1 AND archived_at IS NULL FOR UPDATE',[campaignId]);
      if(!c)throw notFound('Campanha não encontrada.');
      await requireUnit(request,c.unit_id||defaultUnit,db);
      if(!['draft','scheduled'].includes(c.status))throw conflict('Esta campanha não pode mais ser cancelada.');
      await db.query("UPDATE campaigns SET status='cancelled',updated_at=now() WHERE id=$1",[campaignId]);
      await db.query(`UPDATE jobs SET status='cancelled',locked_at=NULL,locked_by=NULL,lock_token=NULL,updated_at=now()
        WHERE idempotency_key=$1 AND status IN ('pending','running','failed')`,[`campaign.generate.${campaignId}`]);
      await db.query("UPDATE campaign_recipients SET status='skipped',last_error='Campaign cancelled' WHERE campaign_id=$1 AND status='pending'",[campaignId]);
      await writeAudit(db,request,{action:'campaign.cancelled',entityType:'campaign',entityId:campaignId,details:{from:c.status}});
    });
    return load(pool,campaignId,request);
  });
  app.post('/v1/campaigns/:id/archive',{preHandler:editors},async(request,reply)=>{
    const campaignId=id(request);
    await transaction(pool,async db=>{
      const {rows:[c]}=await db.query('SELECT status,unit_id FROM campaigns WHERE id=$1 AND archived_at IS NULL FOR UPDATE',[campaignId]);
      if(!c)throw notFound('Campanha não encontrada.');
      await requireUnit(request,c.unit_id||defaultUnit,db);
      if(['scheduled','processing'].includes(c.status))throw conflict('Cancele a campanha antes de arquivar.');
      await db.query('UPDATE campaigns SET archived_at=now(),updated_at=now() WHERE id=$1',[campaignId]);
      await writeAudit(db,request,{action:'campaign.archived',entityType:'campaign',entityId:campaignId});
    });
    return reply.code(204).send();
  });
  app.get('/v1/campaigns/:id/recipients',{preHandler:readers},async request=>{
    const campaignId=id(request);
    await load(pool,campaignId,request);
    const {rows}=await pool.query(`SELECT id,person_id AS "personId",person_name AS name,destination,status,subject,body
      FROM campaign_recipients WHERE campaign_id=$1 ORDER BY destination,id LIMIT 200`,[campaignId]);
    return {items:rows};
  });
  app.get('/v1/campaigns/:id/outbox',{preHandler:readers},async request=>{
    const campaignId=id(request);
    await load(pool,campaignId,request);
    const {rows}=await pool.query('SELECT id,destination,subject,body,created_at AS "createdAt" FROM message_outbox WHERE campaign_id=$1 ORDER BY created_at,id LIMIT 200',[campaignId]);
    return {items:rows,deliveryMode:'internal_outbox'};
  });
}
