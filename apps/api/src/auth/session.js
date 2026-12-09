import {createHash,randomBytes} from 'node:crypto';
import {pool} from '@crm/database';

export const sessionCookie='crm_session';
const sessionHours=Math.max(1,Number(process.env.SESSION_HOURS||8));

export function sessionCookieOptions(){
  return {
    httpOnly:true,
    secure:process.env.COOKIE_SECURE==='true',
    sameSite:'strict',
    path:'/api',
    maxAge:sessionHours*60*60
  };
}

export function tokenHash(token){
  return createHash('sha256').update(token).digest('hex');
}

export async function createSession(user,request){
  const token=randomBytes(32).toString('base64url');
  const hash=tokenHash(token);
  await pool.query(`
    INSERT INTO user_sessions(user_id,token_hash,expires_at,user_agent,ip_address)
    VALUES($1,$2,now()+($3||' hours')::interval,$4,$5)
  `,[user.id,hash,String(sessionHours),request.headers['user-agent']?.slice(0,500)||'',request.ip]);
  return token;
}

export async function revokeSession(token){
  if(!token)return;
  await pool.query('UPDATE user_sessions SET revoked_at=now() WHERE token_hash=$1 AND revoked_at IS NULL',[tokenHash(token)]);
}

export async function authenticate(request,reply){
  const token=request.cookies[sessionCookie];
  if(!token)return reply.code(401).send({error:'unauthorized'});
  const {rows:[user]}=await pool.query(`
    SELECT u.id,u.name,u.email,u.department,u.position,u.phone,u.role,u.must_change_password AS "mustChangePassword"
    FROM user_sessions s
    JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at>now() AND u.status='active'
  `,[tokenHash(token)]);
  if(!user){
    reply.clearCookie(sessionCookie,sessionCookieOptions());
    return reply.code(401).send({error:'unauthorized'});
  }
  request.user=user;
  await pool.query("UPDATE user_sessions SET last_seen_at=now() WHERE token_hash=$1 AND last_seen_at<now()-interval '5 minutes'",[tokenHash(token)]);
}

export function authorize(...roles){
  return async(request,reply)=>{
    await authenticate(request,reply);
    if(reply.sent)return;
    // Senha temporária: só é possível trocar a senha, consultar a sessão e sair.
    if(request.user.mustChangePassword)return reply.code(403).send({error:'password_change_required',message:'Defina uma nova senha para continuar.'});
    if(!roles.includes(request.user.role))return reply.code(403).send({error:'forbidden',message:'Seu perfil não tem permissão para esta ação.'});
  };
}
