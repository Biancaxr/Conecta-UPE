import assert from 'node:assert/strict';
import {after,beforeEach,test} from 'node:test';
import {pool,reserveJob,recoverStaleJobs,completeJob} from '@crm/database';
import {generateCampaign} from '../../worker/src/campaigns.js';
import {processNext} from '../../worker/src/process-next.js';
import {closeAll,createUser,getApp,loginAs,person,resetDatabase} from './helpers.js';

beforeEach(async()=>{
  await getApp();
  await resetDatabase();
  await pool.query('TRUNCATE jobs');
});
after(closeAll);
const input=(extra={})=>({title:'Boas-vindas',subject:'Olá, {{primeiro_nome}}',body:'{{primeiro_nome}}, conte com a UPE.',channel:'E-mail',scope:'Todos',stage:'Todas',course:'Todos',period:'',template:'general',...extra});
const future=()=>new Date(Date.now()+60_000).toISOString();
const signal=()=>new AbortController().signal;
async function setup(){await createUser();return loginAs('admin@upe.br');}
async function draft(call,extra={}){
  const response=await call('POST','/v1/campaigns',input(extra));
  assert.equal(response.statusCode,201,response.body);
  return response.json();
}
async function schedule(call,id){
  const response=await call('POST',`/v1/campaigns/${id}/schedule`,{scheduledAt:future()});
  assert.equal(response.statusCode,200,response.body);
  return response.json();
}
async function run(){
  await pool.query("UPDATE jobs SET run_at=now() WHERE type='campaign.generate'");
  await processNext({workerId:'test',handlers:{'campaign.generate':generateCampaign},logger:{warn(){},error(){}}});
}

test('rascunho, edição e arquivamento com auditoria; papel consulta só lê',async()=>{
  const app=await getApp();
  assert.equal((await app.inject({method:'GET',url:'/v1/campaigns'})).statusCode,401);
  assert.equal((await app.inject({method:'POST',url:'/v1/campaigns/preview',payload:input()})).statusCode,401);
  const admin=await setup();
  await createUser({email:'resp@upe.br',role:'manager'});
  await createUser({email:'consulta@upe.br',role:'viewer'});
  const manager=await loginAs('resp@upe.br'),viewer=await loginAs('consulta@upe.br');
  const c=await draft(manager,{status:'Programada'});
  assert.equal(c.status,'Rascunho');
  assert.equal((await viewer('GET',`/v1/campaigns/${c.id}`)).statusCode,200);
  for(const [method,path,body] of [['POST','/v1/campaigns',input()],['PUT',`/v1/campaigns/${c.id}`,input()],['POST','/v1/campaigns/preview',input()],['POST',`/v1/campaigns/${c.id}/archive`,{}]]){
    assert.equal((await viewer(method,path,body)).statusCode,403);
  }
  assert.equal((await manager('POST',`/v1/campaigns/${c.id}/schedule`,{scheduledAt:future()})).statusCode,403);
  assert.equal((await manager('POST',`/v1/campaigns/${c.id}/cancel`)).statusCode,403);
  assert.equal((await manager('PUT',`/v1/campaigns/${c.id}`,input({title:'Revisada'}))).json().title,'Revisada');
  assert.equal((await admin('POST',`/v1/campaigns/${c.id}/archive`)).statusCode,204);
  assert.equal((await admin('GET','/v1/campaigns')).json().items.length,0);
  assert.equal((await admin('GET',`/v1/campaigns/${c.id}`)).statusCode,404);
  const {rows}=await pool.query("SELECT action FROM audit_log WHERE entity_type='campaign' ORDER BY id");
  assert.deepEqual(rows.map(r=>r.action),['campaign.created','campaign.updated','campaign.archived']);
});

test('público respeita vínculo, etapa, curso, período, consentimento, arquivamento e e-mail pessoal de egresso',async()=>{
  const admin=await setup();
  const p=(await admin('POST','/v1/people',person())).json();
  await admin('POST','/v1/people',person({name:'Sem consentimento',email:'sem@upe.br',personal:'sem@example.com',consent:false}));
  const archived=(await admin('POST','/v1/people',person({email:'arq@upe.br',personal:'arq@example.com'}))).json();
  await admin('POST',`/v1/people/${archived.id}/archive`);
  const alumni=(await admin('POST','/v1/people',person({name:'Carlos Egresso',email:'carlos@upe.br',personal:'carlos@example.com',stage:'Egresso'}))).json();
  const response=await admin('POST','/v1/campaigns/preview',input({scope:'Discente',stage:'Vínculo ativo',course:'Sistemas de Informação',period:'3'}));
  assert.equal(response.statusCode,200,response.body);
  assert.equal(response.json().total,1);
  assert.equal(response.json().items[0].id,p.id);
  assert.equal(response.json().items[0].subject,'Olá, Mariana');
  const onlyAlumni=(await admin('POST','/v1/campaigns/preview',input({recipientIds:[alumni.id]}))).json();
  assert.equal(onlyAlumni.items[0].destination,'carlos@example.com');
  assert.equal((await admin('POST','/v1/campaigns/preview',input({recipientIds:[]}))).json().total,0);
  assert.equal((await admin('POST','/v1/campaigns/preview',input({course:'Pedagogia'}))).json().total,0);
  assert.equal((await admin('POST','/v1/campaigns/preview',input({scope:'Docente'}))).json().total,0);
  assert.equal((await admin('POST','/v1/campaigns/preview',input({period:'4'}))).json().total,0);
});

test('endereço duplicado entre campos de pessoas diferentes gera só um destinatário',async()=>{
  const admin=await setup();
  await admin('POST','/v1/people',person({stage:'Egresso',email:'um@upe.br',personal:'comum@example.com'}));
  await admin('POST','/v1/people',person({email:'comum@example.com',personal:'outro@example.com'}));
  assert.equal((await admin('POST','/v1/campaigns/preview',input())).json().total,1);
  const c=await draft(admin);
  const scheduled=await schedule(admin,c.id);
  assert.equal(scheduled.recipientCount,1);
});

test('agendamento vazio, data inválida, canal e filtros inválidos são rejeitados sem gravar jobs',async()=>{
  const admin=await setup();
  for(const extra of [{title:''},{subject:''},{body:''},{channel:'WhatsApp'},{period:'21'},{scope:'Estranho'},{scope:12},{stage:[]},{stage:'Outra'},{template:'custom'},{recipientIds:['invalid']}]){
    assert.equal((await admin('POST','/v1/campaigns',input(extra))).statusCode,400,JSON.stringify(extra));
  }
  const c=await draft(admin);
  assert.equal((await admin('POST',`/v1/campaigns/${c.id}/schedule`,{scheduledAt:future()})).statusCode,400);
  for(const scheduledAt of ['2026-02-30T10:00:00Z','2030-01-01T10:00','invalid','2020-01-01T00:00:00Z']){
    assert.equal((await admin('POST',`/v1/campaigns/${c.id}/schedule`,{scheduledAt})).statusCode,400);
  }
  assert.equal((await admin('GET',`/v1/campaigns/${c.id}`)).json().status,'Rascunho');
  assert.equal((await pool.query('SELECT * FROM jobs')).rowCount,0);
});

test('aprovação concorrente materializa uma única lista e um único job; rascunho fica imutável',async()=>{
  const admin=await setup();
  await admin('POST','/v1/people',person());
  const c=await draft(admin);
  const scheduledAt=future();
  const responses=await Promise.all([admin('POST',`/v1/campaigns/${c.id}/schedule`,{scheduledAt}),admin('POST',`/v1/campaigns/${c.id}/schedule`,{scheduledAt})]);
  assert.deepEqual(responses.map(r=>r.statusCode).sort(),[200,409]);
  const campaign=(await admin('GET',`/v1/campaigns/${c.id}`)).json();
  assert.equal(campaign.status,'Programada');
  assert.equal(campaign.approvedBy,admin.user.id);
  assert.equal(campaign.recipientCount,1);
  assert.equal((await pool.query("SELECT * FROM jobs WHERE type='campaign.generate'")).rowCount,1);
  assert.equal((await admin('PUT',`/v1/campaigns/${c.id}`,input())).statusCode,409);
  assert.equal((await admin('POST',`/v1/campaigns/${c.id}/archive`)).statusCode,409);
  assert.equal(await reserveJob('early'),null);
});

test('worker gera saída personalizada sem envio e reexecução não duplica mensagens',async()=>{
  const admin=await setup();
  await admin('POST','/v1/people',person());
  const c=await draft(admin);
  await schedule(admin,c.id);
  await run();
  const stored=(await admin('GET',`/v1/campaigns/${c.id}`)).json();
  assert.equal(stored.status,'Concluída');
  assert.equal(stored.generatedCount,1);
  const messages=(await admin('GET',`/v1/campaigns/${c.id}/outbox`)).json();
  assert.equal(messages.deliveryMode,'internal_outbox');
  assert.equal(messages.items.length,1);
  assert.equal(messages.items[0].subject,'Olá, Mariana');
  assert.equal(messages.items[0].body,'Mariana, conte com a UPE.');
  const recipients=(await admin('GET',`/v1/campaigns/${c.id}/recipients`)).json().items;
  assert.equal(recipients[0].status,'generated');
  const {rows:[recipient]}=await pool.query('SELECT * FROM campaign_recipients WHERE campaign_id=$1',[c.id]);
  assert.equal(recipient.sent_at,null);
  // Simula perda da confirmação do job após o COMMIT da saída.
  await pool.query("UPDATE jobs SET status='pending',completed_at=NULL WHERE type='campaign.generate'");
  await run();
  assert.equal((await pool.query('SELECT * FROM message_outbox')).rowCount,1);
  assert.equal((await pool.query("SELECT * FROM audit_log WHERE action='campaign.generated'")).rowCount,1);
});

test('execução revalida revogação, arquivamento e mudança de endereço; preserva o público aprovado',async()=>{
  const admin=await setup();
  const ids=[];
  for(let i=0;i<4;i++)ids.push((await admin('POST','/v1/people',person({email:`p${i}@upe.br`,personal:`p${i}@example.com`}))).json().id);
  const c=await draft(admin);
  await schedule(admin,c.id);
  await pool.query('UPDATE people SET communication_consent=false WHERE id=$1',[ids[0]]);
  await admin('POST',`/v1/people/${ids[1]}/archive`);
  await pool.query("UPDATE people SET institutional_email='changed@upe.br' WHERE id=$1",[ids[2]]);
  await admin('POST','/v1/people',person({email:'new@upe.br',personal:'new@example.com'}));
  await run();
  const {rows}=await pool.query('SELECT status,count(*)::int AS count FROM campaign_recipients GROUP BY status ORDER BY status');
  assert.deepEqual(rows,[{status:'generated',count:1},{status:'skipped',count:3}]);
  assert.equal((await pool.query('SELECT * FROM message_outbox')).rowCount,1);
});

test('cancelar campanha invalida job em execução e destinatários; worker antigo não produz saída',async()=>{
  const admin=await setup();
  await admin('POST','/v1/people',person());
  const c=await draft(admin);
  await schedule(admin,c.id);
  await pool.query('UPDATE jobs SET run_at=now()');
  const job=await reserveJob('worker');
  assert.equal((await admin('POST',`/v1/jobs/${job.id}/cancel`)).statusCode,409);
  assert.equal((await admin('POST',`/v1/campaigns/${c.id}/cancel`)).statusCode,200);
  await assert.rejects(generateCampaign(job,{signal:signal()}),/lease lost/);
  assert.equal(await completeJob(job.id,'worker',job.lock_token),false);
  assert.equal((await admin('POST',`/v1/jobs/${job.id}/retry`)).statusCode,409);
  assert.equal((await pool.query('SELECT * FROM message_outbox')).rowCount,0);
  assert.equal((await admin('GET',`/v1/campaigns/${c.id}/recipients`)).json().items[0].status,'skipped');
});

test('reserva antiga recuperada não produz efeitos, mesmo reutilizando WORKER_ID',async()=>{
  const admin=await setup();
  await admin('POST','/v1/people',person());
  const c=await draft(admin);
  await schedule(admin,c.id);
  await pool.query('UPDATE jobs SET run_at=now()');
  const old=await reserveJob('worker');
  await pool.query("UPDATE jobs SET locked_at=now()-interval '10 minutes'");
  await recoverStaleJobs();
  const current=await reserveJob('worker');
  await assert.rejects(generateCampaign(old,{signal:signal()}),/lease lost/);
  assert.equal((await pool.query('SELECT * FROM message_outbox')).rowCount,0);
  await generateCampaign(current,{signal:signal()});
  assert.equal((await pool.query('SELECT * FROM message_outbox')).rowCount,1);
});
