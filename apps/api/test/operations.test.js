import assert from 'node:assert/strict';
import {after,beforeEach,describe,test} from 'node:test';
import {pool} from '@crm/database';
import {closeAll,createUser,getApp,loginAs,person,resetDatabase} from './helpers.js';

beforeEach(async()=>{
  await getApp();
  await resetDatabase();
  await pool.query('TRUNCATE tickets,notices RESTART IDENTITY CASCADE');
});
after(closeAll);

const future=days=>{const d=new Date();d.setDate(d.getDate()+days);return d.toISOString().slice(0,10);};

describe('processos',()=>{
  test('cria para setor ou pessoa da equipe, muda etapa com histórico e arquiva',async()=>{
    const me=await createUser();
    const admin=await loginAs('admin@upe.br');
    const ana=(await admin('POST','/v1/people',person())).json();
    const created=await admin('POST','/v1/tasks',{title:'Matrícula',owner:'Admin Teste',ownerId:me.id,due:future(2),priority:'Alta',status:'A fazer',personId:ana.id,description:'Conferir'});
    assert.equal(created.statusCode,201);
    const task=created.json();
    assert.deepEqual({status:task.status,priority:task.priority,personName:task.personName,ownerId:task.ownerId},{status:'A fazer',priority:'Alta',personName:'Mariana Costa',ownerId:me.id});

    const moved=await admin('POST',`/v1/tasks/${task.id}/status`,{status:'Concluído'});
    assert.equal(moved.json().status,'Concluído');
    const {rows:[audit]}=await pool.query("SELECT details FROM audit_log WHERE action='task.status_changed'");
    assert.deepEqual(audit.details,{title:'Matrícula',from:'A fazer',to:'Concluído'});

    const group=await admin('POST','/v1/tasks',{title:'Setor',owner:'Escolaridade',due:future(1),priority:'Baixa',status:'Em andamento'});
    assert.equal(group.json().ownerId,'');
    assert.equal((await admin('GET','/v1/tasks')).json().items.length,2);
    assert.equal((await admin('POST',`/v1/tasks/${task.id}/archive`)).statusCode,204);
    assert.equal((await admin('GET','/v1/tasks')).json().items.length,1);
  });

  test('regras e referências',async()=>{
    await createUser();
    const inactive=await createUser({name:'Inativo',email:'inativo@upe.br',role:'manager',status:'inactive'});
    const admin=await loginAs('admin@upe.br');
    const base={title:'X',owner:'Escolaridade',due:future(1),priority:'Média',status:'A fazer'};
    for(const [payload,message] of [
      [{...base,title:' '},'Informe o título do processo.'],
      [{...base,due:''},'Informe o prazo.'],
      [{...base,status:'Pausado'},'Selecione uma etapa válida.'],
      [{...base,ownerId:inactive.id,owner:'Inativo'},'Escolha um responsável ativo da equipe.']
    ]){
      const response=await admin('POST','/v1/tasks',payload);
      assert.equal(response.statusCode,400,message);
      assert.equal(response.json().message,message);
    }
  });

  test('consulta só lê',async()=>{
    await createUser({role:'viewer'});
    const viewer=await loginAs('admin@upe.br');
    assert.equal((await viewer('GET','/v1/tasks')).statusCode,200);
    assert.equal((await viewer('POST','/v1/tasks',{})).statusCode,403);
    assert.equal((await viewer('POST','/v1/calendar-events',{})).statusCode,403);
    assert.equal((await viewer('POST','/v1/tickets',{})).statusCode,403);
    // A lista resumida da equipe (para atribuir) é aberta; a gestão da equipe não.
    assert.deepEqual(Object.keys((await viewer('GET','/v1/users/options')).json().items[0]).sort(),['department','id','name']);
    assert.equal((await viewer('GET','/v1/users')).statusCode,403);
  });
});

describe('eventos do calendário',()=>{
  test('cadastra, filtra por período, edita e exclui; regras de horário',async()=>{
    await createUser();
    const admin=await loginAs('admin@upe.br');
    const base={title:'Reunião',date:future(3),owner:'Admin Teste',time:'14:00',endTime:'15:00',location:'Sala 2',description:''};
    const created=(await admin('POST','/v1/calendar-events',base)).json();
    assert.equal(created.time,'14:00');
    assert.equal((await admin('GET',`/v1/calendar-events?start=${future(0)}&end=${future(5)}`)).json().items.length,1);
    assert.equal((await admin('GET',`/v1/calendar-events?start=${future(10)}&end=${future(20)}`)).json().items.length,0);
    const allDay=(await admin('PUT',`/v1/calendar-events/${created.id}`,{...base,time:'',endTime:''})).json();
    assert.equal(allDay.time,'');
    for(const [patch,message] of [
      [{owner:''},'Preencha título, data e responsável.'],
      [{time:''},'Informe o horário de início ou deixe os dois horários vazios.'],
      [{endTime:'13:00'},'O término deve ser posterior ao início no mesmo dia.']
    ]){
      assert.equal((await admin('POST','/v1/calendar-events',{...base,...patch})).json().message,message);
    }
    assert.equal((await admin('DELETE',`/v1/calendar-events/${created.id}`)).statusCode,204);
    assert.equal((await admin('GET','/v1/calendar-events')).json().items.length,0);
  });
});

describe('atendimento e comunicados',()=>{
  test('dúvida só é concluída com resposta',async()=>{
    await createUser();
    const admin=await loginAs('admin@upe.br');
    const ticket=(await admin('POST','/v1/tickets',{title:'Declaração',requester:'Ana',category:'Vida acadêmica'})).json();
    assert.equal(ticket.status,'Aberto');
    const refused=await admin('PUT',`/v1/tickets/${ticket.id}`,{status:'Resolvido',answer:' '});
    assert.equal(refused.json().message,'Registre uma orientação antes de concluir o atendimento.');
    const resolved=(await admin('PUT',`/v1/tickets/${ticket.id}`,{status:'Resolvido',answer:'Pela secretaria.'})).json();
    assert.equal(resolved.status,'Resolvido');
    assert.ok(resolved.resolvedAt);
  });

  test('comunicado: responsável cria rascunho, só administrador publica, consulta vê só publicados',async()=>{
    await createUser();
    await createUser({name:'Resp',email:'resp@upe.br',role:'manager'});
    await createUser({name:'Consulta',email:'viewer@upe.br',role:'viewer'});
    const admin=await loginAs('admin@upe.br'),manager=await loginAs('resp@upe.br'),viewer=await loginAs('viewer@upe.br');
    const draft=(await manager('POST','/v1/notices',{title:'Semana acadêmica',scope:'Discente',body:'Programação'})).json();
    assert.equal(draft.status,'Rascunho');
    assert.equal(draft.author,'Resp');
    assert.equal((await viewer('GET','/v1/notices')).json().items.length,0);
    assert.equal((await manager('POST',`/v1/notices/${draft.id}/publish`)).statusCode,403);
    assert.equal((await admin('POST',`/v1/notices/${draft.id}/publish`)).json().status,'Publicado');
    assert.equal((await viewer('GET','/v1/notices')).json().items.length,1);
    // Edição pelo responsável volta para rascunho (precisa de nova aprovação).
    assert.equal((await manager('PUT',`/v1/notices/${draft.id}`,{title:'Semana acadêmica 2',scope:'Todos',body:'Nova'})).json().status,'Rascunho');
    assert.equal((await manager('POST','/v1/notices',{title:'Sem corpo',body:' '})).json().message,'Preencha o título e o conteúdo.');
  });
});
