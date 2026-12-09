import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {closeDatabase,pool} from './index.js';

const migrationsDir=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../migrations');
const lockId=73421681;

/** Aplica as migrações pendentes. Exportado para os testes da API. */
export async function migrate(){
  const client=await pool.connect();
  try{
    await client.query('SELECT pg_advisory_lock($1)',[lockId]);
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const files=(await fs.readdir(migrationsDir)).filter(file=>file.endsWith('.sql')).sort();
    const {rows}=await client.query('SELECT name FROM schema_migrations');
    const applied=new Set(rows.map(row=>row.name));
    for(const file of files){
      if(applied.has(file))continue;
      const sql=await fs.readFile(path.join(migrationsDir,file),'utf8');
      await client.query('BEGIN');
      try{
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations(name) VALUES($1)',[file]);
        await client.query('COMMIT');
        console.info(`Applied migration ${file}`);
      }catch(error){
        await client.query('ROLLBACK');
        throw error;
      }
    }
  }finally{
    await client.query('SELECT pg_advisory_unlock($1)',[lockId]).catch(()=>{});
    client.release();
  }
}

// Executado pela linha de comando (npm run db:migrate / serviço migrate do Compose).
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  try{
    await migrate();
    console.info('Database migrations are up to date');
  }catch(error){
    console.error(error);
    process.exitCode=1;
  }finally{
    await closeDatabase();
  }
}
