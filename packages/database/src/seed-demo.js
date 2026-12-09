import {pool,closeDatabase} from './index.js';
import {hashPassword} from '../../../apps/api/src/auth/password.js';

// IDs estáveis: repetir o seed não duplica nem sobrescreve alterações da apresentação.
const id=n=>`de000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const unit='00000000-0000-0000-0000-000000000001';
const db=await pool.connect();
async function insert(table,record){
  const fields=Object.keys(record);
  return db.query(`INSERT INTO ${table}(${fields.join(',')}) VALUES(${fields.map((_,i)=>'$'+(i+1)).join(',')}) ON CONFLICT DO NOTHING`,Object.values(record));
}
try{
  await db.query('BEGIN');
  await db.query('SELECT pg_advisory_xact_lock(73421682)');
  const {rows:[admin]}=await db.query("SELECT id,name FROM users WHERE role='admin' AND status='active' ORDER BY created_at LIMIT 1");
  if(!admin)throw new Error('Crie o administrador antes de executar o seed.');
  const {rows:[dates]}=await db.query(`SELECT to_char(now() AT TIME ZONE 'America/Sao_Paulo','YYYY-MM-DD') AS today,
    to_char((now() AT TIME ZONE 'America/Sao_Paulo')+interval '3 days','YYYY-MM-DD') AS soon,
    to_char((now() AT TIME ZONE 'America/Sao_Paulo')+interval '10 days','YYYY-MM-DD') AS later,
    to_char((now() AT TIME ZONE 'America/Sao_Paulo')-interval '2 days','YYYY-MM-DD') AS past`);
  const password=await hashPassword(process.env.DEMO_TEAM_PASSWORD||'DemoConecta2026!');
  for(const [n,name,role,department] of [[1,'Cintia','manager','Relacionamento acadêmico'],[2,'Rafael Lima','manager','Extensão'],[3,'Beatriz Costa','viewer','Consulta institucional']]){
    await insert('users',{id:id(n),name,email:`equipe${n}@example.test`,department,position:'Perfil demonstrativo',role,status:'active',password_hash:password,must_change_password:true});
  }
  await insert('institution_units',{id:id(10),name:'Unidade de Extensão'});
  for(const n of [1,2,3])await insert('unit_access',{user_id:id(n),unit_id:id(10)});
  const course='Sistemas de Informação';
  for(const name of [course,'Administração'])await insert('academic_courses',{unit_id:unit,name});
  const names=['Ana Clara','Bruno Santos','Camila Oliveira','Diego Alves','Elisa Martins','Felipe Rocha','Gabriela Melo','Henrique Silva','Isabela Monteiro Duarte','João Henrique Tavares','Larissa Bezerra Costa','Marcos Vinícius Azevedo'];
  for(let i=0;i<names.length;i++){
    const stage='Vínculo ativo';
    await insert('people',{id:id(100+i),name:names[i]+'',relationship_type:i>=8?'Docente':'Discente',journey_stage:stage,
      course_or_department:i%2===0?course:'Administração',academic_period:i<8?i%4+2:null,
      institutional_email:`pessoa${i+1}@example.test`,personal_email:i===1?null:`pessoa${i+1}.pessoal@example.test`,
      birth_date:i===0?'1998-'+dates.today.slice(5):'1999-06-15',joined_at:i===11?'2016-'+dates.today.slice(5):'2023-03-01',
      employment_status:'Não informado',notes:'Dados fictícios para apresentação. Nenhuma mensagem deve ser enviada externamente.',communication_consent:i!==4});
    await db.query(`INSERT INTO person_history(person_id,text,actor_id,actor_label)
      SELECT $1,'Cadastro demonstrativo criado para apresentação.',$2,$3
      WHERE NOT EXISTS(SELECT 1 FROM person_history WHERE person_id=$1 AND text='Cadastro demonstrativo criado para apresentação.')`,[id(100+i),admin.id,admin.name]);
  }
  for(const [n,name,course] of [[112,'Renata Almeida Farias','Sistemas de Informação'],[113,'Paulo Henrique Mendonça','Administração']]){
    await insert('people',{id:id(n),name,relationship_type:'Servidor',journey_stage:'Vínculo ativo',course_or_department:course,
      institutional_email:`servidor${n-111}@example.test`,employment_status:'Não informado',
      notes:'Pessoa fictícia para apresentação. Apoio administrativo ao curso. Nenhum envio externo.',communication_consent:false});
  }
  for(let i=0;i<5;i++)await insert('tasks',{id:id(300+i),title:['Conferir documentação de matrícula','Responder acompanhamento de aluno','Organizar oficina de extensão','Revisar público do edital','Concluir atendimento acadêmico'][i],
    description:'Demanda fictícia para o roteiro de apresentação.',person_id:id(100+i),owner_id:id(i%2+1),owner_label:i%2?'Rafael Lima':'Cintia',due_date:i===0?dates.past:i===4?dates.later:dates.soon,priority:i===0?'high':'medium',status:i===4?'completed':i===1?'in_progress':'todo'});
  await insert('calendar_events',{id:id(400),title:'Oficina de tecnologia e extensão',event_date:dates.soon,start_time:'14:00',end_time:'16:00',category:'Extensão',owner_id:id(2),owner_label:'Rafael Lima',location:'Sala demonstrativa',description:'Evento fictício da apresentação.'});
  await insert('calendar_events',{id:id(401),title:'Encontro de alunos e professores',event_date:dates.later,start_time:'10:00',end_time:'11:00',category:'Institucional',owner_id:id(1),owner_label:'Cintia'});
  await insert('tickets',{id:id(410),title:'Como atualizar meu contato pessoal?',requester:'Diego Alves',category:'Vida acadêmica',status:'open'});
  await insert('tickets',{id:id(411),title:'Orientações para matrícula',requester:'Camila Oliveira',category:'Vida acadêmica',status:'resolved',answer:'Exemplo de resposta: consulte a orientação publicada e confirme os documentos com o setor responsável.',resolved_at:new Date()});
  await insert('notices',{id:id(420),title:'Inscrições para oficina',body:'Comunicado fictício para apresentar a divulgação dirigida à comunidade.',audience:'Discente',status:'published',created_by:admin.id,published_at:new Date()});
  await insert('campaigns',{id:id(430),title:'Boas-vindas aos estudantes',subject:'Olá, {{primeiro_nome}}! Bem-vindo ao Conecta',body:'Esta é uma mensagem fictícia da apresentação. Confira as oportunidades e mantenha seus contatos atualizados.',channel:'email',status:'draft',template_key:'general',filters:JSON.stringify({scope:'Discente',stage:'Todas',course:'Todos',period:''}),unit_id:unit,created_by:admin.id});
  const criteria=JSON.stringify({courses:[course],types:['Discente'],stages:['Vínculo ativo'],minPeriod:2,maxPeriod:5});
  await insert('audience_segments',{id:id(440),unit_id:unit,name:'Estudantes de SI para acompanhamento',criteria,created_by:admin.id});
  await insert('academic_opportunities',{id:id(450),unit_id:unit,title:'Monitoria de tecnologia',kind:'Monitoria',description:'Oportunidade fictícia para revisar critérios e gerar rascunho. Período de 2 a 5 e vínculo ativo.',due_on:dates.later,criteria,owner_id:id(1)});
  await insert('extension_partners',{id:id(460),unit_id:unit,name:'Organização parceira',kind:'Organização demonstrativa',city:'Cidade fictícia'});
  await insert('extension_projects',{id:id(470),unit_id:unit,title:'Tecnologia para a comunidade',description:'Projeto fictício com oficina, participantes e parceria.',course,owner_id:id(2)});
  await insert('project_units',{project_id:id(470),unit_id:id(10)});
  await insert('project_partners',{project_id:id(470),partner_id:id(460)});
  await insert('project_events',{project_id:id(470),event_id:id(400)});
  for(const n of [101,105])await insert('project_participants',{id:id(n+500),project_id:id(470),person_id:id(n),status:'confirmed'});
  await insert('person_relationships',{id:id(480),person_id:id(103),unit_id:unit,type:'Discente',stage:'Vínculo ativo',course:'Administração',period:5,started_on:dates.today,current:true});
  await insert('person_interactions',{id:id(490),person_id:id(100),unit_id:unit,author_id:admin.id,kind:'Atendimento',body:'Interação fictícia: estudante solicitou informações sobre participação na oficina.'});
  await insert('person_handoffs',{id:id(491),person_id:id(100),source_unit_id:unit,target_unit_id:id(10),owner_id:id(2),created_by:admin.id,reason:'Confirmar participação e orientar documentação',due_on:dates.soon});
  await insert('handoff_history',{handoff_id:id(491),interaction_id:id(490)});
  await insert('radar_deadlines',{id:id(500),unit_id:unit,title:'Encerramento da revisão de matrícula',kind:'Matrícula',due_on:dates.soon,description:'Prazo fictício conectado ao público, processo e campanha.',owner_id:id(1),segment_id:id(440)});
  await insert('deadline_people',{deadline_id:id(500),person_id:id(100)});
  await insert('deadline_tasks',{deadline_id:id(500),task_id:id(300)});
  await insert('deadline_campaigns',{deadline_id:id(500),campaign_id:id(430)});
  await insert('deadline_projects',{deadline_id:id(500),project_id:id(470)});
  await db.query('COMMIT');
  console.info('Seed demonstrativo concluído: 14 pessoas (8 alunos, 4 professores e 2 servidores), 3 perfis de equipe e cenários dos módulos. Reexecução preserva os registros existentes.');
}catch(error){await db.query('ROLLBACK');console.error(error.message);process.exitCode=1;}
finally{db.release();await closeDatabase();}
