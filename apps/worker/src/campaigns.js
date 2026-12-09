import {pool} from '@crm/database';
import {queueMail} from '@crm/database/mail';

/** Gera a caixa de saída local numa transação. Não realiza chamadas a provedores. */
export async function generateCampaign(job,{signal}){
  const db=await pool.connect();
  try{
    await db.query('BEGIN');
    signal.throwIfAborted();
    // Mesma ordem do cancelamento: campanha antes do job, evitando deadlock.
    const {rows:[campaign]}=await db.query('SELECT * FROM campaigns WHERE id=$1 FOR UPDATE',[job.payload.campaignId]);
    const {rows:[lease]}=await db.query("SELECT 1 FROM jobs WHERE id=$1 AND status='running' AND locked_by=$2 AND lock_token=$3 FOR UPDATE",[job.id,job.locked_by,job.lock_token]);
    if(!lease)throw new Error('Job lease lost');
    signal.throwIfAborted();
    if(!campaign)throw new Error('Campaign not found');
    // Reexecução após falha entre COMMIT e completeJob não duplica a saída.
    if(campaign.status==='scheduled'&&campaign.approved_at){
      await db.query(`INSERT INTO message_outbox(recipient_id,campaign_id,destination,subject,body)
        SELECT r.id,r.campaign_id,r.destination,r.subject,r.body FROM campaign_recipients r
        JOIN people p ON p.id=r.person_id
        WHERE r.campaign_id=$1 AND r.status='pending' AND p.archived_at IS NULL AND p.communication_consent
          AND (CASE WHEN $2 THEN r.destination=lower(p.institutional_email) OR r.destination=lower(p.personal_email)
            ELSE r.destination=lower(CASE WHEN p.journey_stage='Egresso' THEN p.personal_email ELSE COALESCE(p.institutional_email,p.personal_email) END) END)
        ON CONFLICT(recipient_id) DO NOTHING`,[campaign.id,Boolean(campaign.filters.audiences)]);
      if(campaign.filters.audiences){
        const {rows}=await db.query('SELECT * FROM message_outbox WHERE campaign_id=$1',[campaign.id]);
        for(const m of rows)await queueMail(db,{key:`campaign:${m.recipient_id}`,recipientId:m.recipient_id,unitId:campaign.unit_id,destination:m.destination,subject:m.subject,body:m.body});
      }
      await db.query(`UPDATE campaign_recipients r SET status=CASE WHEN EXISTS(SELECT 1 FROM message_outbox m WHERE m.recipient_id=r.id) THEN 'generated' ELSE 'skipped' END,
        last_error=CASE WHEN EXISTS(SELECT 1 FROM message_outbox m WHERE m.recipient_id=r.id) THEN NULL ELSE 'Contact unavailable or consent revoked' END
        WHERE campaign_id=$1 AND status='pending'`,[campaign.id]);
      signal.throwIfAborted();
      await db.query("UPDATE campaigns SET status='completed',updated_at=now() WHERE id=$1",[campaign.id]);
      await db.query(`INSERT INTO audit_log(actor_label,action,entity_type,entity_id,details)
        VALUES('Worker','campaign.generated','campaign',$1::text,jsonb_build_object('deliveryMode','internal_outbox',
          'generated',(SELECT count(*) FROM campaign_recipients WHERE campaign_id=$1::uuid AND status='generated'),
          'skipped',(SELECT count(*) FROM campaign_recipients WHERE campaign_id=$1::uuid AND status='skipped')))`,[campaign.id]);
    }
    await db.query('COMMIT');
  }catch(error){
    await db.query('ROLLBACK').catch(()=>{});
    throw error;
  }finally{
    db.release();
  }
}
