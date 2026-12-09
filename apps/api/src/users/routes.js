import {pool} from '@crm/database';
import {hashPassword,verifyPassword} from '../auth/password.js';
import {authenticate,authorize,sessionCookie,tokenHash} from '../auth/session.js';
import {transaction,writeAudit} from '../audit.js';
import {badRequest,conflict,notFound} from '../http-error.js';

const admins=authorize('admin');
const readers=authorize('admin','manager','viewer');
const roles=['admin','manager','viewer'];
const statuses=['active','inactive'];
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const userColumns=`id,name,email,department,position,phone,role,status,
  (password_hash IS NOT NULL) AS "hasPassword",must_change_password AS "mustChangePassword",created_at AS "createdAt"`;

const text=value=>typeof value==='string'?value.trim():'';

/** Dados de perfil comuns ao cadastro da equipe e ao "Meu perfil". Mesmas mensagens do app. */
function cleanProfile(body={}){
  const p={name:text(body.name),email:text(body.email).toLowerCase(),phone:text(body.phone),department:text(body.department),position:text(body.position)};
  if(!p.name||!p.department)throw badRequest('Informe o nome e o setor do responsável.');
  if(!p.email)throw badRequest('Informe o e-mail do responsável.');
  if(!emailPattern.test(p.email)||p.email.length>150)throw badRequest('Informe um e-mail válido.');
  if(p.name.length>100||p.department.length>80||p.position.length>100||p.phone.length>30)throw badRequest('Revise o tamanho dos campos.');
  return p;
}

function checkPassword(password){
  if(typeof password!=='string'||password.length<12)throw badRequest('A senha precisa ter pelo menos 12 caracteres.');
  if(password.length>1024)throw badRequest('A senha é longa demais.');
}

async function withUniqueEmail(fn){
  try{
    return await fn();
  }catch(error){
    if(error.code==='23505'&&error.constraint==='users_email_unique')throw conflict('Este e-mail já pertence a outro responsável.');
    throw error;
  }
}

/** Nome novo aparece nos processos e eventos atribuídos (como `profileUpdateReferences` no app atual). */
async function updateReferences(db,user){
  await db.query('UPDATE tasks SET owner_label=$1,updated_at=now() WHERE owner_id=$2',[user.name,user.id]);
  await db.query('UPDATE calendar_events SET owner_label=$1,updated_at=now() WHERE owner_id=$2',[user.name,user.id]);
}

async function revokeSessions(db,userId,exceptToken){
  await db.query('UPDATE user_sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL AND token_hash<>$2',[userId,exceptToken?tokenHash(exceptToken):'']);
}

async function activeAdmins(db){
  const {rows:[{count}]}=await db.query("SELECT count(*)::int AS count FROM users WHERE role='admin' AND status='active'");
  return count;
}

function userId(request){
  if(!uuid.test(request.params.id))throw notFound('Responsável não encontrado.');
  return request.params.id;
}

export async function registerUserRoutes(app){
  // ——— Conta da própria pessoa ———

  /** Edição do próprio perfil (no app atual, "Meu perfil"). */
  app.patch('/v1/auth/me',{preHandler:authenticate},async request=>{
    const profile=cleanProfile(request.body);
    return withUniqueEmail(()=>transaction(pool,async db=>{
      const {rows:[user]}=await db.query(`
        UPDATE users SET name=$1,email=$2,phone=$3,department=$4,position=$5,updated_at=now() WHERE id=$6 RETURNING ${userColumns}
      `,[profile.name,profile.email,profile.phone,profile.department,profile.position,request.user.id]);
      await updateReferences(db,user);
      await writeAudit(db,request,{action:'user.profile_updated',entityType:'user',entityId:user.id,details:{name:user.name}});
      return {user};
    }));
  });

  /** Troca da própria senha. Obrigatória depois de uma senha temporária; encerra as outras sessões. */
  app.post('/v1/auth/password',{preHandler:authenticate},async request=>{
    const {currentPassword,newPassword}=request.body??{};
    checkPassword(newPassword);
    if(newPassword===currentPassword)throw badRequest('A nova senha precisa ser diferente da atual.');
    const {rows:[user]}=await pool.query('SELECT password_hash FROM users WHERE id=$1',[request.user.id]);
    if(!await verifyPassword(String(currentPassword??''),user?.password_hash))throw badRequest('A senha atual não confere.');
    const hash=await hashPassword(newPassword);
    await transaction(pool,async db=>{
      await db.query('UPDATE users SET password_hash=$1,must_change_password=false,updated_at=now() WHERE id=$2',[hash,request.user.id]);
      await revokeSessions(db,request.user.id,request.cookies[sessionCookie]);
      await writeAudit(db,request,{action:'user.password_changed',entityType:'user',entityId:request.user.id});
    });
    return {user:{...request.user,mustChangePassword:false}};
  });

  /** Pessoas ativas da equipe para atribuir processos e eventos (só nome e setor, para qualquer perfil). */
  app.get('/v1/users/options',{preHandler:readers},async()=>{
    const {rows}=await pool.query("SELECT id,name,department FROM users WHERE status='active' ORDER BY name");
    return {items:rows};
  });

  // ——— Equipe (somente administradores) ———

  app.get('/v1/users',{preHandler:admins},async()=>{
    const {rows}=await pool.query(`SELECT ${userColumns} FROM users ORDER BY created_at,id`);
    return {items:rows};
  });

  /**
   * Cadastra responsável. Com `temporaryPassword`, a pessoa já pode entrar e troca a senha no
   * primeiro acesso; sem ela, o cadastro serve para atribuições, como no app atual.
   */
  app.post('/v1/users',{preHandler:admins},async(request,reply)=>{
    const profile=cleanProfile(request.body);
    const role=request.body?.role??'manager';
    const status=request.body?.status??'active';
    if(!roles.includes(role)||!statuses.includes(status))throw badRequest('Selecione um perfil e um status válidos.');
    const temporary=request.body?.temporaryPassword;
    if(temporary!=null&&temporary!=='')checkPassword(temporary);
    const hash=temporary?await hashPassword(temporary):null;
    const user=await withUniqueEmail(()=>transaction(pool,async db=>{
      const {rows:[created]}=await db.query(`
        INSERT INTO users(name,email,phone,department,position,role,status,password_hash,must_change_password)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING ${userColumns}
      `,[profile.name,profile.email,profile.phone,profile.department,profile.position,role,status,hash,!!hash]);
      await writeAudit(db,request,{action:'user.created',entityType:'user',entityId:created.id,details:{name:created.name,role,status}});
      return created;
    }));
    reply.code(201);
    return {user};
  });

  app.put('/v1/users/:id',{preHandler:admins},async request=>{
    const id=userId(request);
    const profile=cleanProfile(request.body);
    const self=id===request.user.id;
    // O administrador não remove a própria função nem se desativa.
    const role=self?'admin':request.body?.role;
    const status=self?'active':request.body?.status;
    if(!roles.includes(role)||!statuses.includes(status))throw badRequest('Selecione um perfil e um status válidos.');
    const user=await withUniqueEmail(()=>transaction(pool,async db=>{
      const {rows:[old]}=await db.query('SELECT role,status FROM users WHERE id=$1 FOR UPDATE',[id]);
      if(!old)throw notFound('Responsável não encontrado.');
      const losesAdmin=old.role==='admin'&&old.status==='active'&&(role!=='admin'||status!=='active');
      if(losesAdmin&&await activeAdmins(db)<=1)throw conflict('Mantenha pelo menos um administrador ativo.');
      const {rows:[updated]}=await db.query(`
        UPDATE users SET name=$1,email=$2,phone=$3,department=$4,position=$5,role=$6,status=$7,updated_at=now()
        WHERE id=$8 RETURNING ${userColumns}
      `,[profile.name,profile.email,profile.phone,profile.department,profile.position,role,status,id]);
      if(status==='inactive')await revokeSessions(db,id);
      await updateReferences(db,updated);
      await writeAudit(db,request,{action:'user.updated',entityType:'user',entityId:id,details:{name:updated.name,role,status}});
      return updated;
    }));
    return {user};
  });

  /** Ativa ou desativa (`teamToggleStatus`). Desativar encerra as sessões da pessoa. */
  app.post('/v1/users/:id/status',{preHandler:admins},async request=>{
    const id=userId(request);
    if(id===request.user.id)throw conflict('Você não pode desativar o próprio perfil.');
    const user=await transaction(pool,async db=>{
      const {rows:[old]}=await db.query('SELECT role,status FROM users WHERE id=$1 FOR UPDATE',[id]);
      if(!old)throw notFound('Responsável não encontrado.');
      if(old.status==='active'&&old.role==='admin'&&await activeAdmins(db)<=1)throw conflict('Mantenha pelo menos um administrador ativo.');
      const status=old.status==='active'?'inactive':'active';
      const {rows:[updated]}=await db.query(`UPDATE users SET status=$1,updated_at=now() WHERE id=$2 RETURNING ${userColumns}`,[status,id]);
      if(status==='inactive')await revokeSessions(db,id);
      await writeAudit(db,request,{action:status==='active'?'user.activated':'user.deactivated',entityType:'user',entityId:id,details:{name:updated.name}});
      return updated;
    });
    return {user};
  });

  /** Senha temporária definida pelo administrador (recuperação sem e-mail). Encerra as sessões da pessoa. */
  app.post('/v1/users/:id/password',{preHandler:admins},async(request,reply)=>{
    const id=userId(request);
    if(id===request.user.id)throw badRequest('Para alterar a sua senha, use "Meu perfil".');
    const temporary=request.body?.temporaryPassword;
    checkPassword(temporary);
    const hash=await hashPassword(temporary);
    await transaction(pool,async db=>{
      const {rows:[user]}=await db.query('UPDATE users SET password_hash=$1,must_change_password=true,updated_at=now() WHERE id=$2 RETURNING name',[hash,id]);
      if(!user)throw notFound('Responsável não encontrado.');
      await revokeSessions(db,id);
      await writeAudit(db,request,{action:'user.password_reset',entityType:'user',entityId:id,details:{name:user.name}});
    });
    return reply.code(204).send();
  });
}
