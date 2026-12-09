import {closeDatabase,pool} from '@crm/database';
import {hashPassword} from './auth/password.js';

const name=process.env.BOOTSTRAP_ADMIN_NAME?.trim()||'Administrador do CRM';
const email=process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
const password=process.env.BOOTSTRAP_ADMIN_PASSWORD;

try{
  if(!email||!password)throw new Error('BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD are required');
  const {rows:[existing]}=await pool.query('SELECT id FROM users WHERE email=$1',[email]);
  if(existing){
    console.info('Administrator already exists; no changes applied');
  }else{
    const passwordHash=await hashPassword(password);
    await pool.query(`
      INSERT INTO users(name,email,password_hash,department,position,role,status)
      VALUES($1,$2,$3,'Gestão de Relacionamento','Administração do CRM','admin','active')
    `,[name,email,passwordHash]);
    console.info('Administrator created');
  }
}catch(error){
  console.error(error.message);
  process.exitCode=1;
}finally{
  await closeDatabase();
}
