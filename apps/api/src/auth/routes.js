import {createHash} from 'node:crypto';
import {pool} from '@crm/database';
import {hashPassword,verifyPassword} from './password.js';
import {authenticate,createSession,revokeSession,sessionCookie,sessionCookieOptions,tokenHash} from './session.js';

const loginSchema={
  body:{
    type:'object',additionalProperties:false,required:['email','password'],
    properties:{
      email:{type:'string',format:'email',maxLength:254},
      password:{type:'string',minLength:1,maxLength:1024}
    }
  }
};
const dummyPasswordHash=await hashPassword('not-a-real-password');

function attemptKey(request,email){
  return createHash('sha256').update(`${request.ip}\n${email}\n${process.env.AUTH_RATE_LIMIT_PEPPER||'local-only'}`).digest('hex');
}

async function blocked(key){
  const {rows:[attempt]}=await pool.query('SELECT blocked_until FROM auth_login_attempts WHERE key=$1',[key]);
  return attempt?.blocked_until&&new Date(attempt.blocked_until)>new Date();
}

async function recordFailure(key){
  await pool.query(`
    INSERT INTO auth_login_attempts(key,attempts,window_started,blocked_until)
    VALUES($1,1,now(),NULL)
    ON CONFLICT(key) DO UPDATE SET
      attempts=CASE WHEN auth_login_attempts.window_started<now()-interval '15 minutes' THEN 1 ELSE auth_login_attempts.attempts+1 END,
      window_started=CASE WHEN auth_login_attempts.window_started<now()-interval '15 minutes' THEN now() ELSE auth_login_attempts.window_started END,
      blocked_until=CASE
        WHEN auth_login_attempts.window_started>=now()-interval '15 minutes' AND auth_login_attempts.attempts+1>=5 THEN now()+interval '15 minutes'
        ELSE NULL
      END
  `,[key]);
}

async function audit(actor,action,request,details={}){
  await pool.query(`
    INSERT INTO audit_log(actor_id,actor_label,action,entity_type,entity_id,details,request_id,source_ip)
    VALUES($1,$2,$3,'auth',$4,$5,$6,$7)
  `,[actor?.id||null,actor?.name||'Não autenticado',action,actor?.id||null,details,request.id,request.ip]);
}

export async function registerAuthRoutes(app){
  app.post('/v1/auth/login',{schema:loginSchema},async(request,reply)=>{
    const email=request.body.email.trim().toLowerCase();
    const key=attemptKey(request,email);
    if(await blocked(key))return reply.code(429).send({error:'too_many_attempts'});
    const {rows:[user]}=await pool.query(`
      SELECT id,name,email,password_hash,department,position,phone,role,status,must_change_password
      FROM users WHERE email=$1
    `,[email]);
    const passwordValid=await verifyPassword(request.body.password,user?.password_hash||dummyPasswordHash);
    const valid=user?.status==='active'&&passwordValid;
    if(!valid){
      await recordFailure(key);
      await audit(null,'auth.login_failed',request,{emailHash:createHash('sha256').update(email).digest('hex')});
      return reply.code(401).send({error:'invalid_credentials'});
    }
    await pool.query('DELETE FROM auth_login_attempts WHERE key=$1',[key]);
    const token=await createSession(user,request);
    reply.setCookie(sessionCookie,token,sessionCookieOptions());
    await audit(user,'auth.login_succeeded',request);
    return {user:{id:user.id,name:user.name,email:user.email,department:user.department,position:user.position,phone:user.phone,role:user.role,mustChangePassword:user.must_change_password}};
  });

  app.get('/v1/auth/me',{preHandler:authenticate},async request=>({user:request.user}));

  app.post('/v1/auth/logout',async(request,reply)=>{
    const token=request.cookies[sessionCookie];
    const {rows:[user]}=token?await pool.query(`
      SELECT u.id,u.name FROM user_sessions s JOIN users u ON u.id=s.user_id
      WHERE s.token_hash=$1 AND s.revoked_at IS NULL
    `,[tokenHash(token)]):{rows:[]};
    await revokeSession(token);
    reply.clearCookie(sessionCookie,sessionCookieOptions());
    if(user)await audit(user,'auth.logout',request);
    return reply.code(204).send();
  });
}
