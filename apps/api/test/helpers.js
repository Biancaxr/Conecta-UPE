import {pool} from '@crm/database';
import {migrate} from '@crm/database/migrate';
import {hashPassword} from '../src/auth/password.js';
import {buildApp} from '../src/app.js';

export const password='senha-de-teste-123';

let app;
export async function getApp(){
  if(!app){
    await migrate();
    app=await buildApp({logger:process.env.DEBUG_API_TESTS==='true'?{level:'error'}:false});
  }
  return app;
}

/** Banco limpo a cada teste (audit_log só aceita inserção; TRUNCATE não passa pelo gatilho). */
export async function resetDatabase(){
  await pool.query('TRUNCATE person_history,people,user_sessions,auth_login_attempts,audit_log,tasks,calendar_events,users RESTART IDENTITY CASCADE');
}

export async function createUser({name='Admin Teste',email='admin@upe.br',role='admin',status='active',mustChange=false}={}){
  const {rows:[user]}=await pool.query(`
    INSERT INTO users(name,email,password_hash,department,position,role,status,must_change_password)
    VALUES($1,$2,$3,'Gestão de Pessoas','Coordenação',$4,$5,$6) RETURNING id,name,email,role
  `,[name,email,await hashPassword(password),role,status,mustChange]);
  return user;
}

/** Faz login e devolve uma função para chamar a API com o cookie da sessão. */
export async function loginAs(email,pass=password){
  const app=await getApp();
  const response=await app.inject({method:'POST',url:'/v1/auth/login',payload:{email,password:pass}});
  if(response.statusCode!==200)throw new Error(`login falhou: ${response.statusCode} ${response.body}`);
  const cookie=response.cookies.find(c=>c.name==='crm_session');
  const call=(method,url,payload)=>app.inject({method,url,payload,cookies:{crm_session:cookie.value}});
  call.user=response.json().user;
  return call;
}

export const person=(overrides={})=>({
  name:'Mariana Costa',type:'Discente',stage:'Vínculo ativo',course:'Sistemas de Informação',period:'3',
  email:'mariana@upe.br',personal:'mariana@example.com',phone:'(81) 90000-0001',birthday:'2000-05-15',joined:'2023-03-01',
  employment:'',notes:'',consent:true,...overrides
});

export async function closeAll(){
  await app?.close();
  await pool.end();
}
