import {pool} from '@crm/database';
import {authorize} from '../auth/session.js';
import {transaction,writeAudit} from '../audit.js';
import {badRequest,conflict,notFound} from '../http-error.js';
import {csvToPeople} from './csv.js';
import {cleanPerson,duplicateEmailMessage,personError,personStages} from './rules.js';

const readers=authorize('admin','manager','viewer');
const editors=authorize('admin','manager');

/** Colunas devolvidas no mesmo formato que o app usa (apps/web/src/data/schema.ts). */
const personColumns=`
  p.id, p.name, p.relationship_type AS type, p.journey_stage AS stage, p.course_or_department AS course,
  COALESCE(p.academic_period::text,'') AS period, COALESCE(p.institutional_email,'') AS email,
  COALESCE(p.personal_email,'') AS personal, COALESCE(p.phone,'') AS phone,
  COALESCE(to_char(p.birth_date,'YYYY-MM-DD'),'') AS birthday, COALESCE(to_char(p.joined_at,'YYYY-MM-DD'),'') AS joined,
  COALESCE(p.employment_status,'') AS employment, p.notes, p.communication_consent AS consent,
  p.created_at AS "createdAt", p.updated_at AS "updatedAt"`;

const sortColumns={
  name:'p.name',
  type:'p.relationship_type',
  course:'p.course_or_department',
  stage:`array_position(ARRAY['${personStages.join("','")}']::text[],p.journey_stage)`,
  contact:'(p.personal_email IS NOT NULL)'
};

const values=p=>[
  p.name,p.type,p.stage,p.course,p.period?Number(p.period):null,p.email||null,p.personal||null,p.phone||null,
  p.birthday||null,p.joined||null,p.employment||null,p.notes,p.consent
];

/** E-mail repetido vira 409 com a mensagem do app (índices únicos da migração 001). */
async function withDuplicateCheck(fn){
  try{
    return await fn();
  }catch(error){
    if(error.code==='23505'&&/people_(institutional|personal)_email_unique/.test(error.constraint||''))throw conflict(duplicateEmailMessage);
    throw error;
  }
}

async function addHistory(db,request,personId,text){
  await db.query('INSERT INTO person_history(person_id,text,actor_id,actor_label) VALUES($1,$2,$3,$4)',[personId,text,request.user.id,request.user.name]);
}

async function loadPerson(db,id){
  const {rows:[person]}=await db.query(`SELECT ${personColumns} FROM people p WHERE p.id=$1 AND p.archived_at IS NULL`,[id]);
  if(!person)return undefined;
  const {rows:history}=await db.query(`
    SELECT occurred_at AS at, text, actor_label AS author FROM person_history WHERE person_id=$1 ORDER BY occurred_at, id
  `,[id]);
  return {...person,history};
}

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idParam=request=>{
  if(!uuid.test(request.params.id))throw notFound('Pessoa não encontrada.');
  return request.params.id;
};

export async function registerPeopleRoutes(app){
  /** Lista com busca sem acentos, filtros, ordenação e paginação no servidor. */
  app.get('/v1/people',{preHandler:readers},async request=>{
    const {q='',type='',stage='',sort='',dir='asc'}=request.query;
    const page=Math.max(1,Number(request.query.page)||1);
    const pageSize=Math.min(5000,Math.max(1,Number(request.query.pageSize)||10));
    const where=['p.archived_at IS NULL'];
    const params=[];
    if(q.trim()){
      params.push(`%${q.trim()}%`);
      where.push(`conecta_normalize(concat_ws(' ',p.name,p.institutional_email,p.personal_email,p.course_or_department)) LIKE conecta_normalize($${params.length})`);
    }
    if(type&&type!=='Todos'){params.push(type);where.push(`p.relationship_type=$${params.length}`);}
    if(stage&&stage!=='Todas'){params.push(stage);where.push(`p.journey_stage=$${params.length}`);}
    const order=sortColumns[sort]?`${sortColumns[sort]} ${dir==='desc'?'DESC':'ASC'}, p.created_at, p.id`:'p.created_at, p.id';
    params.push(pageSize,(page-1)*pageSize);
    const {rows}=await pool.query(`
      SELECT ${personColumns}, count(*) OVER()::int AS total
      FROM people p WHERE ${where.join(' AND ')}
      ORDER BY ${order} LIMIT $${params.length-1} OFFSET $${params.length}
    `,params);
    return {items:rows.map(({total,...person})=>person),total:rows[0]?.total??0,page,pageSize};
  });

  app.get('/v1/people/:id',{preHandler:readers},async request=>{
    const person=await loadPerson(pool,idParam(request));
    if(!person)throw notFound('Pessoa não encontrada.');
    return person;
  });

  app.post('/v1/people',{preHandler:editors},async(request,reply)=>{
    const person=cleanPerson(request.body);
    const error=personError(person);
    if(error)throw badRequest(error);
    const id=await withDuplicateCheck(()=>transaction(pool,async db=>{
      const {rows:[created]}=await db.query(`
        INSERT INTO people(name,relationship_type,journey_stage,course_or_department,academic_period,institutional_email,
          personal_email,phone,birth_date,joined_at,employment_status,notes,communication_consent)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id
      `,values(person));
      await addHistory(db,request,created.id,'Cadastro de relacionamento criado');
      await writeAudit(db,request,{action:'person.created',entityType:'person',entityId:created.id,details:{name:person.name}});
      return created.id;
    }));
    reply.code(201);
    return loadPerson(pool,id);
  });

  app.put('/v1/people/:id',{preHandler:editors},async request=>{
    const id=idParam(request);
    const person=cleanPerson(request.body);
    const error=personError(person);
    if(error)throw badRequest(error);
    await withDuplicateCheck(()=>transaction(pool,async db=>{
      const {rows:[old]}=await db.query('SELECT journey_stage FROM people WHERE id=$1 AND archived_at IS NULL FOR UPDATE',[id]);
      if(!old)throw notFound('Pessoa não encontrada.');
      await db.query(`
        UPDATE people SET name=$1,relationship_type=$2,journey_stage=$3,course_or_department=$4,academic_period=$5,
          institutional_email=$6,personal_email=$7,phone=$8,birth_date=$9,joined_at=$10,employment_status=$11,notes=$12,
          communication_consent=$13,updated_at=now()
        WHERE id=$14
      `,[...values(person),id]);
      const stageChanged=old.journey_stage!==person.stage;
      await addHistory(db,request,id,stageChanged?`Jornada atualizada: ${old.journey_stage} → ${person.stage}`:'Dados de contato e relacionamento atualizados');
      await writeAudit(db,request,{
        action:'person.updated',entityType:'person',entityId:id,
        details:{name:person.name,...(stageChanged?{stage:{from:old.journey_stage,to:person.stage}}:{})}
      });
    }));
    return loadPerson(pool,id);
  });

  /** Arquiva (não apaga): o cadastro sai das listas e libera os e-mails, o histórico fica. */
  app.post('/v1/people/:id/archive',{preHandler:editors},async(request,reply)=>{
    const id=idParam(request);
    await transaction(pool,async db=>{
      const {rows:[person]}=await db.query('UPDATE people SET archived_at=now(),updated_at=now() WHERE id=$1 AND archived_at IS NULL RETURNING name',[id]);
      if(!person)throw notFound('Pessoa não encontrada.');
      await addHistory(db,request,id,'Cadastro arquivado');
      await writeAudit(db,request,{action:'person.archived',entityType:'person',entityId:id,details:{name:person.name}});
    });
    return reply.code(204).send();
  });

  /**
   * Importação CSV (mesmo formato da exportação). Com `dryRun: true`, só valida e devolve o
   * relatório; sem ele, grava as linhas válidas numa transação e devolve o mesmo relatório.
   */
  app.post('/v1/people/import',{preHandler:editors,bodyLimit:5*1024*1024},async request=>{
    const {csv,dryRun=false}=request.body??{};
    if(typeof csv!=='string')throw badRequest('Envie o conteúdo do arquivo CSV.');
    const parsed=csvToPeople(csv);
    if(parsed.error)throw badRequest(parsed.error);
    if(parsed.people.length>5000)throw badRequest('Importe no máximo 5.000 linhas por vez.');

    const {rows:existing}=await pool.query(`
      SELECT lower(institutional_email) AS email, lower(personal_email) AS personal FROM people WHERE archived_at IS NULL
    `);
    const taken={email:new Set(existing.map(r=>r.email).filter(Boolean)),personal:new Set(existing.map(r=>r.personal).filter(Boolean))};
    const report=parsed.people.map(({line,input})=>{
      const person=cleanPerson({employment:'',notes:'',...input});
      let error=personError(person);
      if(!error&&((person.email&&taken.email.has(person.email))||(person.personal&&taken.personal.has(person.personal))))error=duplicateEmailMessage;
      if(!error){
        if(person.email)taken.email.add(person.email);
        if(person.personal)taken.personal.add(person.personal);
      }
      return {line,name:person.name,error,person};
    });
    const valid=report.filter(r=>!r.error);

    if(!dryRun&&valid.length){
      await withDuplicateCheck(()=>transaction(pool,async db=>{
        for(const {person} of valid){
          const {rows:[created]}=await db.query(`
            INSERT INTO people(name,relationship_type,journey_stage,course_or_department,academic_period,institutional_email,
              personal_email,phone,birth_date,joined_at,employment_status,notes,communication_consent)
            VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id
          `,values(person));
          await addHistory(db,request,created.id,'Cadastro importado por CSV');
        }
        await writeAudit(db,request,{action:'person.imported',entityType:'person',details:{created:valid.length,rejected:report.length-valid.length}});
      }));
    }
    return {
      dryRun,
      total:report.length,
      created:dryRun?0:valid.length,
      valid:valid.length,
      rejected:report.filter(r=>r.error).map(({line,name,error})=>({line,name,error}))
    };
  });
}
