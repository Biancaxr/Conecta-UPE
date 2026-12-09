import {pool} from '@crm/database';
import {authorize} from '../auth/session.js';
import {transaction,writeAudit} from '../audit.js';
import {badRequest,notFound} from '../http-error.js';
import {validDate} from '../people/rules.js';
import {requireUnit,defaultUnit} from '../institution/access.js';
import {queueMail} from '@crm/database/mail';

/**
 * Fase 3 do piloto: processos, eventos do calendário, atendimentos e comunicados.
 * O banco guarda códigos (todo, high...); a API fala os rótulos do app (A fazer, Alta...).
 * Mensagens iguais às do app (apps/web/src/domain/operations.ts).
 */
const readers=authorize('admin','manager','viewer');
const editors=authorize('admin','manager');
const admins=authorize('admin');

const taskStatus={'A fazer':'todo','Em andamento':'in_progress','Concluído':'completed'};
const taskPriority={'Alta':'high','Média':'medium','Baixa':'low'};
const ticketStatus={'Aberto':'open','Em atendimento':'in_progress','Resolvido':'resolved'};
const ticketCategories=['Cadastro','Vida acadêmica','Comunicação','Egressos','Institucional'];
const noticeScopes=['Todos','Discente','Docente','Servidor'];
const label=map=>code=>Object.keys(map).find(key=>map[key]===code)??code;

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const timePattern=/^([01]\d|2[0-3]):[0-5]\d$/;
const text=value=>typeof value==='string'?value.trim():'';

function id(request,what){
  if(!uuid.test(request.params.id))throw notFound(`${what} não encontrado.`);
  return request.params.id;
}

/** Valida referências opcionais: pessoa ativa da equipe e pessoa da Comunidade. */
async function checkRefs(db,{ownerId,personId}){
  if(ownerId){
    if(!uuid.test(ownerId))throw badRequest('Responsável inválido.');
    const {rows}=await db.query("SELECT 1 FROM users WHERE id=$1 AND status='active'",[ownerId]);
    if(!rows.length)throw badRequest('Escolha um responsável ativo da equipe.');
  }
  if(personId){
    if(!uuid.test(personId))throw badRequest('Pessoa relacionada inválida.');
    const {rows}=await db.query('SELECT 1 FROM people WHERE id=$1 AND archived_at IS NULL',[personId]);
    if(!rows.length)throw badRequest('A pessoa relacionada não foi encontrada.');
  }
}

// ——— Processos ———

const taskColumns=`t.id,t.title,t.owner_label AS owner,COALESCE(t.owner_id::text,'') AS "ownerId",
  COALESCE(to_char(t.due_date,'YYYY-MM-DD'),'') AS due,t.priority,t.status,COALESCE(t.person_id::text,'') AS "personId",
  COALESCE(p.name,'') AS "personName",t.description,t.created_at AS "createdAt"`;
const taskOut=row=>({...row,priority:label(taskPriority)(row.priority),status:label(taskStatus)(row.status)});

function cleanTask(body={}){
  const t={title:text(body.title),owner:text(body.owner),ownerId:text(body.ownerId),due:text(body.due),priority:text(body.priority),
    status:text(body.status),personId:text(body.personId),description:typeof body.description==='string'?body.description:''};
  if(!t.title)throw badRequest('Informe o título do processo.');
  if(t.title.length>120)throw badRequest('O título deve ter até 120 caracteres.');
  if(!t.owner||t.owner.length>100)throw badRequest('Informe o responsável.');
  if(!validDate(t.due))throw badRequest('Informe o prazo.');
  if(!taskPriority[t.priority])throw badRequest('Selecione uma prioridade válida.');
  if(!taskStatus[t.status])throw badRequest('Selecione uma etapa válida.');
  if(t.description.length>2000)throw badRequest('A descrição deve ter até 2.000 caracteres.');
  return t;
}

async function loadTask(db,taskId){
  const {rows:[task]}=await db.query(`SELECT ${taskColumns} FROM tasks t LEFT JOIN people p ON p.id=t.person_id WHERE t.id=$1 AND t.archived_at IS NULL`,[taskId]);
  return task&&taskOut(task);
}

// ——— Eventos ———

const eventColumns=`e.id,e.title,to_char(e.event_date,'YYYY-MM-DD') AS date,COALESCE(to_char(e.start_time,'HH24:MI'),'') AS time,
  COALESCE(to_char(e.end_time,'HH24:MI'),'') AS "endTime",e.owner_label AS owner,COALESCE(e.owner_id::text,'') AS "ownerId",
  e.location,COALESCE(e.person_id::text,'') AS "personId",COALESCE(p.name,'') AS "personName",e.description,e.created_at AS "createdAt"`;

function cleanEvent(body={}){
  const e={title:text(body.title),date:text(body.date),owner:text(body.owner),ownerId:text(body.ownerId),time:text(body.time),
    endTime:text(body.endTime),location:text(body.location),personId:text(body.personId),description:typeof body.description==='string'?body.description:''};
  if(!e.title||!e.date||!e.owner)throw badRequest('Preencha título, data e responsável.');
  if(!validDate(e.date))throw badRequest('Data inválida.');
  if((e.time&&!timePattern.test(e.time))||(e.endTime&&!timePattern.test(e.endTime)))throw badRequest('Horário inválido.');
  if(e.endTime&&!e.time)throw badRequest('Informe o horário de início ou deixe os dois horários vazios.');
  if(e.endTime&&e.endTime<=e.time)throw badRequest('O término deve ser posterior ao início no mesmo dia.');
  if(e.title.length>140||e.owner.length>100||e.location.length>250||e.description.length>2000)throw badRequest('Revise o tamanho dos campos.');
  return e;
}

async function loadEvent(db,eventId){
  const {rows:[event]}=await db.query(`SELECT ${eventColumns} FROM calendar_events e LEFT JOIN people p ON p.id=e.person_id WHERE e.id=$1 AND e.archived_at IS NULL`,[eventId]);
  return event;
}

// ——— Atendimentos e comunicados ———

const ticketColumns=`id,title,requester,category,status,answer,created_at AS "createdAt",resolved_at AS "resolvedAt"`;
const ticketOut=row=>({...row,status:label(ticketStatus)(row.status)});
const noticeColumns=`n.id,n.title,n.audience AS scope,n.body,n.status,n.created_at AS "createdAt",n.published_at AS "publishedAt",COALESCE(u.name,'') AS author`;
const noticeOut=row=>({...row,status:row.status==='published'?'Publicado':row.status==='draft'?'Rascunho':'Arquivado'});

function cleanNotice(body={}){
  const n={title:text(body.title),scope:text(body.scope)||'Todos',body:typeof body.body==='string'?body.body.trim():''};
  if(!n.title||!n.body)throw badRequest('Preencha o título e o conteúdo.');
  if(!noticeScopes.includes(n.scope))throw badRequest('Selecione um público válido.');
  if(n.title.length>140||n.body.length>5000)throw badRequest('Revise o tamanho dos campos.');
  return n;
}

export async function registerOperationsRoutes(app){
  // Processos
  app.get('/v1/tasks',{preHandler:readers},async()=>{
    const {rows}=await pool.query(`SELECT ${taskColumns} FROM tasks t LEFT JOIN people p ON p.id=t.person_id
      WHERE t.archived_at IS NULL AND t.status<>'cancelled' ORDER BY t.created_at DESC,t.id LIMIT 2000`);
    return {items:rows.map(taskOut)};
  });

  app.post('/v1/tasks',{preHandler:editors},async(request,reply)=>{
    const t=cleanTask(request.body);
    const taskId=await transaction(pool,async db=>{
      await checkRefs(db,t);
      const {rows:[row]}=await db.query(`
        INSERT INTO tasks(title,description,person_id,owner_id,owner_label,due_date,priority,status)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id
      `,[t.title,t.description,t.personId||null,t.ownerId||null,t.owner,t.due,taskPriority[t.priority],taskStatus[t.status]]);
      await writeAudit(db,request,{action:'task.created',entityType:'task',entityId:row.id,details:{title:t.title,owner:t.owner,status:t.status}});
      return row.id;
    });
    reply.code(201);
    return loadTask(pool,taskId);
  });

  app.put('/v1/tasks/:id',{preHandler:editors},async request=>{
    const taskId=id(request,'Processo');
    const t=cleanTask(request.body);
    await transaction(pool,async db=>{
      await checkRefs(db,t);
      const {rowCount}=await db.query(`
        UPDATE tasks SET title=$1,description=$2,person_id=$3,owner_id=$4,owner_label=$5,due_date=$6,priority=$7,status=$8,updated_at=now()
        WHERE id=$9 AND archived_at IS NULL
      `,[t.title,t.description,t.personId||null,t.ownerId||null,t.owner,t.due,taskPriority[t.priority],taskStatus[t.status],taskId]);
      if(!rowCount)throw notFound('Processo não encontrado.');
      await writeAudit(db,request,{action:'task.updated',entityType:'task',entityId:taskId,details:{title:t.title,owner:t.owner,status:t.status}});
    });
    return loadTask(pool,taskId);
  });

  /** Mudança de etapa pelo quadro: fica no histórico com a etapa anterior. */
  app.post('/v1/tasks/:id/status',{preHandler:editors},async request=>{
    const taskId=id(request,'Processo');
    const status=text(request.body?.status);
    if(!taskStatus[status])throw badRequest('Selecione uma etapa válida.');
    await transaction(pool,async db=>{
      const {rows:[old]}=await db.query('SELECT title,status FROM tasks WHERE id=$1 AND archived_at IS NULL FOR UPDATE',[taskId]);
      if(!old)throw notFound('Processo não encontrado.');
      await db.query('UPDATE tasks SET status=$1,updated_at=now() WHERE id=$2',[taskStatus[status],taskId]);
      await writeAudit(db,request,{action:'task.status_changed',entityType:'task',entityId:taskId,details:{title:old.title,from:label(taskStatus)(old.status),to:status}});
    });
    return loadTask(pool,taskId);
  });

  app.post('/v1/tasks/:id/archive',{preHandler:editors},async(request,reply)=>{
    const taskId=id(request,'Processo');
    await transaction(pool,async db=>{
      const {rows:[task]}=await db.query('UPDATE tasks SET archived_at=now(),updated_at=now() WHERE id=$1 AND archived_at IS NULL RETURNING title',[taskId]);
      if(!task)throw notFound('Processo não encontrado.');
      await writeAudit(db,request,{action:'task.archived',entityType:'task',entityId:taskId,details:{title:task.title}});
    });
    return reply.code(204).send();
  });

  // Eventos do calendário
  app.get('/v1/calendar-events',{preHandler:readers},async request=>{
    const start=validDate(String(request.query.start??''))?request.query.start:'1900-01-01';
    const end=validDate(String(request.query.end??''))?request.query.end:'2200-12-31';
    const {rows}=await pool.query(`SELECT ${eventColumns} FROM calendar_events e LEFT JOIN people p ON p.id=e.person_id
      WHERE e.archived_at IS NULL AND e.event_date BETWEEN $1 AND $2 ORDER BY e.event_date,e.start_time NULLS FIRST,e.title LIMIT 5000`,[start,end]);
    return {items:rows};
  });

  app.post('/v1/calendar-events',{preHandler:editors},async(request,reply)=>{
    const e=cleanEvent(request.body);
    const eventId=await transaction(pool,async db=>{
      await checkRefs(db,e);
      const {rows:[row]}=await db.query(`
        INSERT INTO calendar_events(title,event_date,start_time,end_time,category,owner_id,owner_label,person_id,location,description)
        VALUES($1,$2,$3,$4,'Eventos',$5,$6,$7,$8,$9) RETURNING id
      `,[e.title,e.date,e.time||null,e.endTime||null,e.ownerId||null,e.owner,e.personId||null,e.location,e.description]);
      await writeAudit(db,request,{action:'event.created',entityType:'calendar_event',entityId:row.id,details:{title:e.title,date:e.date,owner:e.owner}});
      return row.id;
    });
    reply.code(201);
    return loadEvent(pool,eventId);
  });

  app.put('/v1/calendar-events/:id',{preHandler:editors},async request=>{
    const eventId=id(request,'Evento');
    const e=cleanEvent(request.body);
    await transaction(pool,async db=>{
      await checkRefs(db,e);
      const {rowCount}=await db.query(`
        UPDATE calendar_events SET title=$1,event_date=$2,start_time=$3,end_time=$4,owner_id=$5,owner_label=$6,person_id=$7,location=$8,
          description=$9,updated_at=now() WHERE id=$10 AND archived_at IS NULL
      `,[e.title,e.date,e.time||null,e.endTime||null,e.ownerId||null,e.owner,e.personId||null,e.location,e.description,eventId]);
      if(!rowCount)throw notFound('Evento não encontrado.');
      await writeAudit(db,request,{action:'event.updated',entityType:'calendar_event',entityId:eventId,details:{title:e.title,date:e.date,owner:e.owner}});
    });
    return loadEvent(pool,eventId);
  });

  /** "Excluir" arquiva: o evento some da agenda, mas continua no banco para a auditoria. */
  app.delete('/v1/calendar-events/:id',{preHandler:editors},async(request,reply)=>{
    const eventId=id(request,'Evento');
    await transaction(pool,async db=>{
      const {rows:[event]}=await db.query('UPDATE calendar_events SET archived_at=now(),updated_at=now() WHERE id=$1 AND archived_at IS NULL RETURNING title',[eventId]);
      if(!event)throw notFound('Evento não encontrado.');
      await writeAudit(db,request,{action:'event.deleted',entityType:'calendar_event',entityId:eventId,details:{title:event.title}});
    });
    return reply.code(204).send();
  });

  // Atendimentos
  app.get('/v1/tickets',{preHandler:readers},async request=>{
    const {rows}=await pool.query(`SELECT ${ticketColumns} FROM tickets WHERE status<>'cancelled' AND (unit_id IS NULL OR unit_id=$3 OR $1 OR EXISTS(SELECT 1 FROM unit_access a WHERE a.unit_id=tickets.unit_id AND a.user_id=$2)) ORDER BY created_at DESC,id LIMIT 2000`,[request.user.role==='admin',request.user.id,defaultUnit]);
    return {items:rows.map(ticketOut)};
  });

  app.post('/v1/tickets',{preHandler:editors},async(request,reply)=>{
    const t={title:text(request.body?.title),requester:text(request.body?.requester),category:text(request.body?.category)||'Cadastro'};
    if(!t.title||!t.requester)throw badRequest('Informe o assunto e o solicitante.');
    if(!ticketCategories.includes(t.category))throw badRequest('Selecione uma categoria válida.');
    if(t.title.length>200||t.requester.length>100)throw badRequest('Revise o tamanho dos campos.');
    const ticket=await transaction(pool,async db=>{
      const {rows:[row]}=await db.query(`INSERT INTO tickets(title,requester,category) VALUES($1,$2,$3) RETURNING ${ticketColumns}`,[t.title,t.requester,t.category]);
      await writeAudit(db,request,{action:'ticket.created',entityType:'ticket',entityId:row.id,details:{title:t.title,requester:t.requester}});
      return row;
    });
    reply.code(201);
    return ticketOut(ticket);
  });

  app.put('/v1/tickets/:id',{preHandler:editors},async request=>{
    const ticketId=id(request,'Atendimento');
    const {rows:[accessTicket]}=await pool.query('SELECT unit_id,protocol,reply_email,answer FROM tickets WHERE id=$1',[ticketId]);
    if(accessTicket?.unit_id)await requireUnit(request,accessTicket.unit_id);
    const status=text(request.body?.status);
    const answer=typeof request.body?.answer==='string'?request.body.answer.trim():'';
    if(!ticketStatus[status])throw badRequest('Selecione uma situação válida.');
    if(status==='Resolvido'&&!answer)throw badRequest('Registre uma orientação antes de concluir o atendimento.');
    if(answer.length>3000)throw badRequest('A resposta deve ter até 3.000 caracteres.');
    const ticket=await transaction(pool,async db=>{
      const {rows:[lockedTicket]}=await db.query('SELECT protocol,reply_email,unit_id,answer FROM tickets WHERE id=$1 FOR UPDATE',[ticketId]);
      const {rows:[row]}=await db.query(`
        UPDATE tickets SET status=$1,answer=$2,updated_at=now(),
          resolved_at=CASE WHEN $1='resolved' THEN COALESCE(resolved_at,now()) ELSE NULL END
        WHERE id=$3 RETURNING ${ticketColumns}
      `,[ticketStatus[status],answer,ticketId]);
      if(!row)throw notFound('Atendimento não encontrado.');
      if(lockedTicket?.protocol&&answer&&answer!==lockedTicket.answer){
        const {rows:[message]}=await db.query('INSERT INTO ticket_messages(ticket_id,body,author) VALUES($1,$2,$3) RETURNING id',[ticketId,answer,request.user.name]);
        await queueMail(db,{key:`reply:${message.id}`,ticketId,unitId:lockedTicket.unit_id,destination:lockedTicket.reply_email,subject:`Resposta ao protocolo ${lockedTicket.protocol}`,body:answer});
      }
      await writeAudit(db,request,{action:'ticket.updated',entityType:'ticket',entityId:ticketId,details:{title:row.title,status}});
      return row;
    });
    return ticketOut(ticket);
  });

  // Comunicados: rascunho → publicação pelo administrador (aprovação).
  app.get('/v1/notices',{preHandler:readers},async request=>{
    const editor=['admin','manager'].includes(request.user.role);
    const {rows}=await pool.query(`SELECT ${noticeColumns} FROM notices n LEFT JOIN users u ON u.id=n.created_by
      WHERE n.status<>'archived' ${editor?'':"AND n.status='published'"} ORDER BY n.created_at DESC,n.id LIMIT 2000`);
    return {items:rows.map(noticeOut)};
  });

  app.post('/v1/notices',{preHandler:editors},async(request,reply)=>{
    const n=cleanNotice(request.body);
    const noticeId=await transaction(pool,async db=>{
      const {rows:[row]}=await db.query("INSERT INTO notices(title,body,audience,status,created_by) VALUES($1,$2,$3,'draft',$4) RETURNING id",[n.title,n.body,n.scope,request.user.id]);
      await writeAudit(db,request,{action:'notice.created',entityType:'notice',entityId:row.id,details:{title:n.title,scope:n.scope}});
      return row.id;
    });
    reply.code(201);
    const {rows:[row]}=await pool.query(`SELECT ${noticeColumns} FROM notices n LEFT JOIN users u ON u.id=n.created_by WHERE n.id=$1`,[noticeId]);
    return noticeOut(row);
  });

  /** Editar um comunicado publicado por quem não é administrador devolve para rascunho (nova aprovação). */
  app.put('/v1/notices/:id',{preHandler:editors},async request=>{
    const noticeId=id(request,'Comunicado');
    const n=cleanNotice(request.body);
    await transaction(pool,async db=>{
      const {rows:[old]}=await db.query("SELECT status FROM notices WHERE id=$1 AND status<>'archived' FOR UPDATE",[noticeId]);
      if(!old)throw notFound('Comunicado não encontrado.');
      const status=old.status==='published'&&request.user.role!=='admin'?'draft':old.status;
      await db.query(`UPDATE notices SET title=$1,body=$2,audience=$3,status=$4,
        published_at=CASE WHEN $4='published' THEN published_at ELSE NULL END,updated_at=now() WHERE id=$5`,[n.title,n.body,n.scope,status,noticeId]);
      await writeAudit(db,request,{action:'notice.updated',entityType:'notice',entityId:noticeId,details:{title:n.title,scope:n.scope,status}});
    });
    const {rows:[row]}=await pool.query(`SELECT ${noticeColumns} FROM notices n LEFT JOIN users u ON u.id=n.created_by WHERE n.id=$1`,[noticeId]);
    return noticeOut(row);
  });

  app.post('/v1/notices/:id/publish',{preHandler:admins},async request=>{
    const noticeId=id(request,'Comunicado');
    await transaction(pool,async db=>{
      const {rows:[row]}=await db.query("UPDATE notices SET status='published',published_at=now(),updated_at=now() WHERE id=$1 AND status='draft' RETURNING title",[noticeId]);
      if(!row)throw notFound('Rascunho não encontrado.');
      await writeAudit(db,request,{action:'notice.published',entityType:'notice',entityId:noticeId,details:{title:row.title}});
    });
    const {rows:[row]}=await pool.query(`SELECT ${noticeColumns} FROM notices n LEFT JOIN users u ON u.id=n.created_by WHERE n.id=$1`,[noticeId]);
    return noticeOut(row);
  });
}
