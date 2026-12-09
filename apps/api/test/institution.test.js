import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {after,beforeEach,test} from 'node:test';
import {pool} from '@crm/database';
import {scanInstitution} from '../../worker/src/institution.js';
import {closeAll,createUser,getApp,loginAs,person,resetDatabase} from './helpers.js';
import {defaultUnit} from '../src/institution/access.js';
import {evaluatePerson} from '../src/institution/eligibility.js';

beforeEach(async()=>{
  await getApp();await resetDatabase();
  await pool.query('TRUNCATE institution_units,jobs CASCADE');
  await pool.query("INSERT INTO institution_units(id,name,is_default) VALUES($1,'Universidade de Pernambuco',true)",[defaultUnit]);
  await pool.query("INSERT INTO institution_automation_rules(unit_id,code) VALUES($1,'participation_relationship'),($1,'overdue_followup')",[defaultUnit]);
});
after(closeAll);
async function setup(){await createUser();return loginAs('admin@upe.br');}
async function post(call,url,body){const r=await call('POST',url,body);assert.equal(r.statusCode,201,r.body);return r.json();}
async function grant(admin,unitId,userId,allowed=true){const r=await admin('POST',`/v1/institution/units/${unitId}/access`,{userId,allowed});assert.equal(r.statusCode,200,r.body);}

test('migração 007 preserva cadastros anteriores e histórico do vínculo principal',async()=>{
  const db=await pool.connect();
  try{
    await db.query('BEGIN');await db.query('CREATE SCHEMA upgrade_case');await db.query('SET LOCAL search_path=upgrade_case,public');
    for(const name of ['001_initial.sql','002_authentication.sql','003_audit_actor_retention.sql','004_people_team.sql','005_job_leases.sql','006_campaign_outbox.sql'])await db.query(await fs.readFile(new URL(`../../../packages/database/migrations/${name}`,import.meta.url),'utf8'));
    const {rows:[p]}=await db.query("INSERT INTO people(name,relationship_type,journey_stage,course_or_department,academic_period,personal_email,notes,communication_consent) VALUES('Pessoa anterior','Discente','Egresso','Curso anterior',3,'anterior@example.com','Preservar nota',true) RETURNING id");
    await db.query(await fs.readFile(new URL('../../../packages/database/migrations/007_institutional_workspace.sql',import.meta.url),'utf8'));
    assert.equal((await db.query('SELECT count(*)::int AS n FROM person_relationships WHERE person_id=$1',[p.id])).rows[0].n,1);
    await db.query("UPDATE people SET journey_stage='Pós-graduação',course_or_department='Novo curso' WHERE id=$1",[p.id]);
    const {rows}=await db.query('SELECT * FROM person_relationships WHERE person_id=$1 ORDER BY primary_current',[p.id]);
    assert.equal(rows.length,2);assert.equal(rows[0].stage,'Egresso');assert.equal(rows[0].current,false);assert.equal(rows[1].stage,'Pós-graduação');
    assert.equal((await db.query('SELECT notes FROM people WHERE id=$1',[p.id])).rows[0].notes,'Preservar nota');
  }finally{await db.query('ROLLBACK');db.release();}
});

test('critério é explicável por vínculo, não combina curso de um com período de outro',async()=>{
  const p={id:'x',name:'Pessoa',journey_stage:'Vínculo ativo',communication_consent:true,institutional_email:'p@example.com'};
  const c={courses:['Curso B'],types:[],stages:[],minPeriod:1,maxPeriod:3};
  assert.equal(evaluatePerson(p,[{course:'Curso A',period:2},{course:'Curso B',period:8}],c).status,'ineligible');
  const unknown=evaluatePerson(p,[{course:'Curso B',period:null}],c);
  assert.equal(unknown.status,'needs_review');assert.ok(unknown.reasons.includes('Período não informado'));
  const eligible=evaluatePerson(p,[{course:'Curso B',period:2}],c);
  assert.equal(eligible.status,'eligible');assert.ok(eligible.reasons.includes('Curso contemplado'));assert.ok(eligible.reasons.includes('Período elegível'));
});

test('múltiplos vínculos, oportunidade revisada e rascunho usam a mesma campanha existente',async()=>{
  const admin=await setup();
  const p=await post(admin,'/v1/people',person({stage:'Egresso'}));
  await post(admin,`/v1/people/${p.id}/relationships`,{unitId:defaultUnit,type:'Discente',stage:'Pós-graduação',course:'Curso de retorno',period:'2'});
  const opportunity=await post(admin,'/v1/institution/opportunities',{title:'Bolsa de retorno',kind:'Bolsa',dueOn:'2050-12-10',criteria:{courses:['Curso de retorno'],stages:['Pós-graduação'],minPeriod:1,maxPeriod:3}});
  const audience=await admin('GET',`/v1/institution/opportunities/${opportunity.id}/audience`);
  assert.equal(audience.statusCode,200,audience.body);assert.equal(audience.json().counts.eligible,1);
  const c=await post(admin,`/v1/institution/opportunities/${opportunity.id}/campaign`,{personIds:[p.id]});
  const loaded=(await admin('GET',`/v1/campaigns/${c.id}`)).json();
  assert.equal(loaded.status,'Rascunho');assert.equal(loaded.opportunityId,opportunity.id);assert.deepEqual(loaded.recipientIds,[p.id]);
  const workspace=(await admin('GET',`/v1/people/${p.id}/workspace`)).json();
  assert.equal(workspace.relationships.length,2);assert.equal((await admin('GET',`/v1/people/${p.id}`)).json().stage,'Egresso');
  assert.equal((await pool.query("SELECT * FROM jobs WHERE type='campaign.generate'")).rowCount,0);
});

test('segmento atualiza público e criação do rascunho revalida consentimento',async()=>{
  const admin=await setup(),p=await post(admin,'/v1/people',person({period:'1'}));
  const segment=await post(admin,'/v1/institution/segments',{name:'Segundo período',criteria:{minPeriod:2,maxPeriod:2}});
  assert.equal((await admin('GET',`/v1/institution/segments/${segment.id}/audience`)).json().counts.eligible,0);
  assert.equal((await admin('PUT',`/v1/people/${p.id}`,person({period:'2'}))).statusCode,200);
  assert.equal((await admin('GET',`/v1/institution/segments/${segment.id}/audience`)).json().counts.contactable,1);
  await admin('PUT',`/v1/people/${p.id}`,person({period:'2',consent:false}));
  assert.equal((await admin('POST',`/v1/institution/segments/${segment.id}/campaign`,{personIds:[p.id]})).statusCode,400);
  assert.equal((await pool.query('SELECT * FROM campaigns')).rowCount,0);
});

test('passagem valida destino, compartilha só notas selecionadas e revogação vale na leitura',async()=>{
  const admin=await setup(),bob=await createUser({name:'Destino',email:'destino@upe.br',role:'manager'}),stranger=await createUser({email:'outro@upe.br',role:'manager'});
  const unitA=await post(admin,'/v1/institution/units',{name:'Setor de origem'}),unitB=await post(admin,'/v1/institution/units',{name:'Setor de destino'}),p=await post(admin,'/v1/people',person());
  const shared=await post(admin,`/v1/people/${p.id}/interactions`,{unitId:unitA.id,kind:'Atendimento',body:'Orientação necessária ao destino'});
  await post(admin,`/v1/people/${p.id}/interactions`,{unitId:unitA.id,kind:'Atendimento',body:'Nota não selecionada'});
  const body={sourceUnitId:unitA.id,targetUnitId:unitB.id,ownerId:bob.id,reason:'Acompanhar retorno',dueOn:'2050-12-01',historyIds:[shared.id]};
  assert.equal((await admin('POST',`/v1/people/${p.id}/handoffs`,body)).statusCode,400);
  assert.equal((await pool.query('SELECT * FROM person_handoffs')).rowCount,0);
  await grant(admin,unitB.id,bob.id);
  const h=await post(admin,`/v1/people/${p.id}/handoffs`,body),dest=await loginAs(bob.email),other=await loginAs(stranger.email);
  const workspace=(await dest('GET',`/v1/people/${p.id}/workspace`)).json();
  assert.deepEqual(workspace.interactions.map(i=>i.body),['Orientação necessária ao destino']);assert.equal(workspace.handoffs.length,1);
  assert.equal((await other('GET',`/v1/people/${p.id}/workspace`)).json().interactions.length,0);
  for(const unitId of [unitA.id,unitB.id])assert.equal((await admin('GET',`/v1/institution/radar?unitId=${unitId}&start=2050-12-01&end=2050-12-28`)).json().counts.pendingHandoffs,1);
  assert.equal((await dest('POST',`/v1/institution/handoffs/${h.id}/status`,{status:'closed',response:''})).statusCode,400);
  assert.equal((await dest('POST',`/v1/institution/handoffs/${h.id}/status`,{status:'closed',response:'Resolvido no destino.'})).statusCode,200);
  assert.equal((await admin('GET',`/v1/institution/radar?unitId=${unitA.id}&start=2050-12-01&end=2050-12-28`)).json().counts.pendingHandoffs,0);
  await grant(admin,unitB.id,bob.id,false);
  assert.equal((await dest('GET',`/v1/people/${p.id}/workspace`)).json().interactions.length,0);
  assert.equal((await dest('POST',`/v1/institution/handoffs/${h.id}/status`,{status:'in_progress'})).statusCode,403);
});

test('permissões de unidade protegem busca, relações, oportunidades e campanhas derivadas',async()=>{
  const admin=await setup(),reader=await createUser({email:'consulta@upe.br',role:'viewer'}),manager=await createUser({email:'gestao@upe.br',role:'manager'}),viewer=await loginAs(reader.email),editor=await loginAs(manager.email);
  const u=await post(admin,'/v1/institution/units',{name:'Unidade restrita'}),p=await post(admin,'/v1/people',person());
  const opportunity=await post(admin,'/v1/institution/opportunities',{unitId:u.id,title:'Oportunidade reservada',kind:'Monitoria',dueOn:'2050-12-01'});
  const campaign=await post(admin,`/v1/institution/opportunities/${opportunity.id}/campaign`,{personIds:[p.id]});
  assert.equal((await viewer('GET',`/v1/institution/opportunities?unitId=${u.id}`)).statusCode,403);
  assert.equal((await viewer('GET',`/v1/institution/opportunities/${opportunity.id}/audience`)).statusCode,403);
  assert.equal((await viewer('GET',`/v1/campaigns/${campaign.id}`)).statusCode,403);
  assert.equal((await viewer('GET',`/v1/campaigns/${campaign.id}/recipients`)).statusCode,403);
  assert.equal((await viewer('GET','/v1/campaigns')).json().items.length,0);
  assert.equal((await viewer('GET','/v1/institution/search?q=reservada')).json().items.length,0);
  assert.equal((await editor('PUT',`/v1/campaigns/${campaign.id}`,{title:'Alterada',subject:'Assunto',body:'Corpo'})).statusCode,403);
  assert.equal((await viewer('POST','/v1/institution/deadlines',{title:'Sem permissão'})).statusCode,403);
  assert.equal((await viewer('POST',`/v1/people/${p.id}/interactions`,{kind:'X',body:'X'})).statusCode,403);
  await grant(admin,u.id,reader.id);
  assert.equal((await viewer('GET',`/v1/campaigns/${campaign.id}`)).statusCode,200);
  assert.ok((await viewer('GET','/v1/institution/search?q=reservada')).json().items.length>=2);
});

test('Radar liga público, tarefas, campanhas e responsável sem criar cópias',async()=>{
  const admin=await setup(),p=await post(admin,'/v1/people',person());
  const task=await post(admin,'/v1/tasks',{title:'Conferir matrícula',owner:'Escolaridade',due:'2050-12-05',priority:'Alta',status:'A fazer',personId:p.id});
  const c=await post(admin,'/v1/campaigns',{title:'Lembrete de matrícula',subject:'Matrícula',body:'Olá',channel:'E-mail'});
  assert.ok((await admin('GET','/v1/institution/search?q=informacao')).json().items.some(item=>item.kind==='Curso'));
  const deadline=await post(admin,'/v1/institution/deadlines',{title:'Matrícula do semestre',kind:'Matrícula',dueOn:'2050-12-05',ownerId:admin.user.id,personIds:[p.id],taskIds:[task.id],campaignIds:[c.id]});
  const detail=await admin('GET',`/v1/institution/deadlines/${deadline.id}`);
  assert.equal(detail.statusCode,200,detail.body);assert.equal(detail.json().pendingCount,1);assert.equal(detail.json().people[0].id,p.id);assert.equal(detail.json().campaigns[0].id,c.id);
  const radar=await admin('GET','/v1/institution/radar?start=2050-12-01&end=2050-12-28');
  assert.equal(radar.statusCode,200,radar.body);assert.equal(radar.json().items.filter(i=>i.kind==='deadline').length,1);assert.equal(radar.json().items.filter(i=>i.kind==='task').length,1);
  assert.equal((await pool.query('SELECT * FROM tasks')).rowCount,1);
  assert.equal((await admin('GET','/v1/institution/radar?start=2050-12-28&end=2050-12-01')).statusCode,400);
});

test('projeto liga unidades, parceiro e evento; confirmação dispara um único vínculo sem apagar o egresso',async()=>{
  const admin=await setup(),p=await post(admin,'/v1/people',person({stage:'Egresso'}));
  const partner=await post(admin,'/v1/institution/partners',{name:'Organização de teste',city:'Município de teste'});
  const event=await post(admin,'/v1/calendar-events',{title:'Encontro de extensão',date:'2050-12-05',owner:'Extensão'});
  const project=await post(admin,'/v1/institution/projects',{title:'Projeto de teste',course:'Curso cadastrado',partnerIds:[partner.id],eventIds:[event.id]});
  assert.equal((await admin('POST','/v1/institution/automations/participation_relationship',{enabled:true})).statusCode,200);
  for(let i=0;i<2;i++)await post(admin,`/v1/institution/projects/${project.id}/participants`,{personId:p.id,status:'confirmed'});
  const workspace=(await admin('GET',`/v1/people/${p.id}/workspace`)).json();
  assert.equal(workspace.relationships.length,2);assert.equal(workspace.relationships.filter(r=>r.type==='Extensão').length,1);
  assert.equal((await admin('GET',`/v1/people/${p.id}`)).json().stage,'Egresso');
  const projects=(await admin('GET','/v1/institution/projects')).json().items;
  assert.equal(projects[0].partners[0].id,partner.id);assert.equal(projects[0].units[0].id,defaultUnit);
  assert.equal((await admin('GET',`/v1/institution/projects/${project.id}`)).json().events[0].id,event.id);
  assert.equal((await pool.query("SELECT * FROM crm_events WHERE type='participation.confirmed'")).rowCount,1);
  assert.equal((await pool.query('SELECT * FROM institution_automation_runs')).rowCount,1);
});

test('worker gera pendência de prazo com disparador registrado e sem ciclos ou duplicatas',async()=>{
  const admin=await setup(),p=await post(admin,'/v1/people',person());
  await post(admin,'/v1/tasks',{title:'Prazo vencido',owner:'Escolaridade',due:'2020-01-01',priority:'Alta',status:'A fazer',personId:p.id});
  await admin('POST','/v1/institution/automations/overdue_followup',{enabled:true});
  for(let i=0;i<2;i++)await scanInstitution({}, {signal:new AbortController().signal});
  const {rows}=await pool.query('SELECT * FROM tasks');assert.equal(rows.length,2);assert.equal(rows.filter(t=>t.automation_event_id).length,1);
  assert.equal((await pool.query("SELECT * FROM crm_events WHERE type='task.overdue'")).rowCount,1);
  assert.equal((await pool.query('SELECT * FROM institution_automation_runs')).rowCount,1);
});
