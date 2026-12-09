import assert from 'node:assert/strict';
import {after,beforeEach,describe,test} from 'node:test';
import {pool} from '@crm/database';
import {closeAll,createUser,getApp,loginAs,person,resetDatabase} from './helpers.js';

beforeEach(async()=>{
  await getApp();
  await resetDatabase();
});
after(closeAll);

describe('permissões por papel',()=>{
  test('sem sessão nenhuma rota de negócio responde',async()=>{
    const app=await getApp();
    for(const [method,url] of [['GET','/v1/people'],['POST','/v1/people'],['GET','/v1/users'],['PATCH','/v1/auth/me']]){
      const response=await app.inject({method,url,payload:{}});
      assert.equal(response.statusCode,401,`${method} ${url}`);
    }
  });

  test('matriz: consulta só lê; responsável edita pessoas; só administrador gerencia a equipe',async()=>{
    await createUser();
    await createUser({name:'Resp',email:'resp@upe.br',role:'manager'});
    await createUser({name:'Consulta',email:'viewer@upe.br',role:'viewer'});
    const admin=await loginAs('admin@upe.br'),manager=await loginAs('resp@upe.br'),viewer=await loginAs('viewer@upe.br');
    const expectations=[
      [viewer,'GET','/v1/people',undefined,200],
      [viewer,'POST','/v1/people',person(),403],
      [viewer,'GET','/v1/users',undefined,403],
      [manager,'POST','/v1/people',person(),201],
      [manager,'GET','/v1/users',undefined,403],
      [manager,'POST','/v1/users',{name:'X',email:'x@upe.br',department:'RH'},403],
      [admin,'GET','/v1/users',undefined,200]
    ];
    for(const [call,method,url,payload,status] of expectations){
      const response=await call(method,url,payload);
      assert.equal(response.statusCode,status,`${call.user.role} ${method} ${url}`);
    }
  });

  test('usuário inativo perde o acesso imediatamente',async()=>{
    await createUser();
    const other=await createUser({name:'Resp',email:'resp@upe.br',role:'manager'});
    const admin=await loginAs('admin@upe.br'),manager=await loginAs('resp@upe.br');
    assert.equal((await manager('GET','/v1/people')).statusCode,200);
    assert.equal((await admin('POST',`/v1/users/${other.id}/status`)).statusCode,200);
    assert.equal((await manager('GET','/v1/people')).statusCode,401);
  });
});

describe('pessoas',()=>{
  test('cria, lista, edita etapa com histórico e auditoria, e arquiva',async()=>{
    await createUser();
    const admin=await loginAs('admin@upe.br');
    const created=await admin('POST','/v1/people',person());
    assert.equal(created.statusCode,201);
    const {id}=created.json();
    assert.deepEqual(created.json().history.map(h=>h.text),['Cadastro de relacionamento criado']);
    assert.equal(created.json().birthday,'2000-05-15');
    assert.equal(created.json().period,'3');

    const updated=await admin('PUT',`/v1/people/${id}`,person({stage:'Egresso',employment:'Empregado'}));
    assert.equal(updated.statusCode,200);
    assert.deepEqual(updated.json().history.map(h=>h.text),['Cadastro de relacionamento criado','Jornada atualizada: Vínculo ativo → Egresso']);
    assert.equal(updated.json().history[1].author,'Admin Teste');

    const {rows:audit}=await pool.query('SELECT action,actor_label,details FROM audit_log WHERE entity_id=$1 ORDER BY id',[id]);
    assert.deepEqual(audit.map(a=>a.action),['person.created','person.updated']);
    assert.deepEqual(audit[1].details.stage,{from:'Vínculo ativo',to:'Egresso'});

    assert.equal((await admin('POST',`/v1/people/${id}/archive`)).statusCode,204);
    assert.equal((await admin('GET',`/v1/people/${id}`)).statusCode,404);
    assert.equal((await admin('GET','/v1/people')).json().total,0);
    // Arquivar libera o e-mail para um novo cadastro.
    assert.equal((await admin('POST','/v1/people',person())).statusCode,201);
  });

  test('regras com as mesmas mensagens do app',async()=>{
    await createUser();
    const admin=await loginAs('admin@upe.br');
    await admin('POST','/v1/people',person());
    const cases=[
      [person({name:'  '}),400,'Informe o nome da pessoa.'],
      [person({email:'',personal:''}),400,'Preencha pelo menos um e-mail de contato.'],
      [person({stage:'Egresso',personal:''}),400,'Para um egresso, informe o e-mail pessoal para manter o vínculo.'],
      [person({name:'Outra',email:'MARIANA@upe.br',personal:''}),409,'Este e-mail já pertence a outra pessoa cadastrada.'],
      [person({name:'Outra',email:'outra@upe.br',personal:'Mariana@Example.com'}),409,'Este e-mail já pertence a outra pessoa cadastrada.'],
      [person({birthday:'2999-01-01',email:'a@upe.br',personal:''}),400,'A data de nascimento não pode ser futura.'],
      [person({period:'25',email:'b@upe.br',personal:''}),400,'Informe um período de 1 a 20.'],
      [person({type:'Visitante',email:'c@upe.br',personal:''}),400,'Selecione um tipo de vínculo válido.']
    ];
    for(const [payload,status,message] of cases){
      const response=await admin('POST','/v1/people',payload);
      assert.equal(response.statusCode,status,message);
      assert.equal(response.json().message,message);
    }
    assert.equal((await admin('GET','/v1/people')).json().total,1);
  });

  test('busca sem acentos, filtros, ordenação e paginação no servidor',async()=>{
    await createUser();
    const admin=await loginAs('admin@upe.br');
    const names=['João Vitor Alves','Ana Beatriz Santos','André Carvalho','Érica Lima','Bruno Silva'];
    for(const [i,name] of names.entries()){
      await admin('POST','/v1/people',person({name,email:`p${i}@upe.br`,personal:'',type:i%2?'Docente':'Discente',stage:i===4?'Pré-ingresso':'Vínculo ativo'}));
    }
    assert.deepEqual((await admin('GET','/v1/people?q=joao')).json().items.map(p=>p.name),['João Vitor Alves']);
    assert.deepEqual((await admin('GET','/v1/people?q=ERICA')).json().items.map(p=>p.name),['Érica Lima']);
    assert.equal((await admin('GET','/v1/people?type=Docente')).json().total,2);
    const sorted=(await admin('GET','/v1/people?sort=name')).json().items.map(p=>p.name);
    assert.equal(sorted[0],'Ana Beatriz Santos');
    assert.equal((await admin('GET','/v1/people?sort=stage&dir=asc')).json().items[0].name,'Bruno Silva');
    const page=(await admin('GET','/v1/people?page=2&pageSize=2')).json();
    assert.equal(page.total,5);
    assert.equal(page.items.length,2);
    assert.equal(page.items[0].name,'André Carvalho');
  });

  test('importação CSV no formato da exportação: valida antes e grava só as linhas válidas',async()=>{
    await createUser();
    const admin=await loginAs('admin@upe.br');
    await admin('POST','/v1/people',person());
    const csv='﻿"Nome";"Vínculo";"Etapa";"Curso / setor";"Período";"E-mail institucional";"E-mail pessoal";"Telefone";"Nascimento";"Ingresso";"Situação profissional";"Receber comunicações"\r\n'+
      '"Lucas Almeida";"Discente";"Vínculo ativo";"Sistemas de Informação";"1";"lucas@upe.br";"";"";"";"";"";"Sim"\r\n'+
      '"Repetida";"Discente";"Vínculo ativo";"Pedagogia";"";"mariana@upe.br";"";"";"";"";"";"Não"\r\n'+
      '"Egressa";"Discente";"Egresso";"Pedagogia";"";"egressa@upe.br";"";"";"";"";"";"Sim"\r\n'+
      '"\'=Fórmula";"Servidor";"Vínculo ativo";"Gestão de Pessoas";"";"formula@upe.br";"";"";"";"";"";"Sim"\r\n';
    const preview=await admin('POST','/v1/people/import',{csv,dryRun:true});
    assert.equal(preview.statusCode,200);
    assert.deepEqual({...preview.json(),rejected:preview.json().rejected.map(r=>r.line)},{dryRun:true,total:4,created:0,valid:2,rejected:[3,4]});
    assert.equal((await admin('GET','/v1/people')).json().total,1);

    const imported=(await admin('POST','/v1/people/import',{csv})).json();
    assert.equal(imported.created,2);
    const list=(await admin('GET','/v1/people?sort=name')).json().items;
    assert.deepEqual(list.map(p=>p.name),['=Fórmula','Lucas Almeida','Mariana Costa']);
    assert.equal(list[1].consent,true);
  });
});

describe('equipe, perfil e senha',()=>{
  test('cadastro, e-mail repetido, renomear atualiza atribuições, proteção do administrador',async()=>{
    const me=await createUser();
    const admin=await loginAs('admin@upe.br');
    const created=await admin('POST','/v1/users',{name:'Maria Oliveira',email:'Maria@Example.com',department:'Escolaridade',position:'Analista'});
    assert.equal(created.statusCode,201);
    const maria=created.json().user;
    assert.equal(maria.role,'manager');
    assert.equal(maria.email,'maria@example.com');
    assert.equal(maria.hasPassword,false);

    const dup=await admin('POST','/v1/users',{name:'Dup',email:'MARIA@example.com',department:'RH'});
    assert.equal(dup.statusCode,409);
    assert.equal(dup.json().message,'Este e-mail já pertence a outro responsável.');

    await pool.query("INSERT INTO tasks(title,owner_id,owner_label) VALUES('Matrícula',$1,'Maria Oliveira')",[maria.id]);
    const renamed=await admin('PUT',`/v1/users/${maria.id}`,{...maria,name:'Maria Costa'});
    assert.equal(renamed.statusCode,200);
    assert.equal((await pool.query('SELECT owner_label FROM tasks')).rows[0].owner_label,'Maria Costa');

    const selfEdit=await admin('PUT',`/v1/users/${me.id}`,{name:'Admin Teste',email:'admin@upe.br',department:'RH',role:'viewer',status:'inactive'});
    assert.equal(selfEdit.json().user.role,'admin');
    assert.equal(selfEdit.json().user.status,'active');
    const selfToggle=await admin('POST',`/v1/users/${me.id}/status`);
    assert.equal(selfToggle.statusCode,409);
    assert.equal(selfToggle.json().message,'Você não pode desativar o próprio perfil.');
  });

  test('senha temporária: entrar, ser obrigado a trocar, sessões antigas encerradas',async()=>{
    await createUser();
    const admin=await loginAs('admin@upe.br');
    const maria=(await admin('POST','/v1/users',{name:'Maria',email:'maria@upe.br',department:'RH',temporaryPassword:'temporaria-123'})).json().user;
    assert.equal(maria.mustChangePassword,true);

    const first=await loginAs('maria@upe.br','temporaria-123');
    assert.equal(first.user.mustChangePassword,true);
    const blocked=await first('GET','/v1/people');
    assert.equal(blocked.statusCode,403);
    assert.equal(blocked.json().error,'password_change_required');
    assert.equal((await first('GET','/v1/auth/me')).statusCode,200);

    assert.equal((await first('POST','/v1/auth/password',{currentPassword:'errada-errada',newPassword:'nova-senha-segura'})).json().message,'A senha atual não confere.');
    assert.equal((await first('POST','/v1/auth/password',{currentPassword:'temporaria-123',newPassword:'curta'})).statusCode,400);
    const changed=await first('POST','/v1/auth/password',{currentPassword:'temporaria-123',newPassword:'nova-senha-segura'});
    assert.equal(changed.statusCode,200);
    assert.equal((await first('GET','/v1/people')).statusCode,200);

    // O administrador redefine: a sessão da pessoa termina e a troca volta a ser obrigatória.
    assert.equal((await admin('POST',`/v1/users/${maria.id}/password`,{temporaryPassword:'outra-temporaria'})).statusCode,204);
    assert.equal((await first('GET','/v1/people')).statusCode,401);
    assert.equal((await loginAs('maria@upe.br','outra-temporaria')).user.mustChangePassword,true);
  });

  test('editar o próprio perfil',async()=>{
    await createUser();
    await createUser({name:'Outro',email:'outro@upe.br',role:'viewer'});
    const admin=await loginAs('admin@upe.br');
    const ok=await admin('PATCH','/v1/auth/me',{name:'Ana Martins',email:'ana@upe.br',department:'RH',position:'',phone:''});
    assert.equal(ok.statusCode,200);
    assert.equal((await admin('GET','/v1/auth/me')).json().user.name,'Ana Martins');
    const dup=await admin('PATCH','/v1/auth/me',{name:'Ana',email:'outro@upe.br',department:'RH'});
    assert.equal(dup.statusCode,409);
    const missing=await admin('PATCH','/v1/auth/me',{name:'Ana',email:'ana@upe.br',department:''});
    assert.equal(missing.json().message,'Informe o nome e o setor do responsável.');
  });
});
