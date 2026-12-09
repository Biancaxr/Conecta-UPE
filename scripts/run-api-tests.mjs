/**
 * Testes da API contra um PostgreSQL descartável (Docker). Com TEST_DATABASE_URL definido,
 * usa esse banco em vez de criar um container. O banco é apagado a cada teste.
 */
import {spawn,spawnSync} from 'node:child_process';
import process from 'node:process';
import {readdirSync} from 'node:fs';
import pg from 'pg';

const container='conecta-api-test';
const port=Number(process.env.TEST_DB_PORT||55432);
let url=process.env.TEST_DATABASE_URL;

function docker(...args){
  const result=spawnSync('docker',args,{encoding:'utf8'});
  if(result.status!==0)throw new Error(`docker ${args.join(' ')} falhou: ${result.stderr||result.error}`);
  return result.stdout.trim();
}

let started=false;
try{
  if(!url){
    spawnSync('docker',['rm','-f',container],{stdio:'ignore'});
    docker('run','-d','--rm','--name',container,'-e','POSTGRES_PASSWORD=test','-e','POSTGRES_DB=conecta_test','-p',`127.0.0.1:${port}:5432`,'postgres:17-alpine');
    started=true;
    for(let i=0;;i++){
      if(spawnSync('docker',['exec',container,'pg_isready','-U','postgres','-d','conecta_test'],{stdio:'ignore'}).status===0)break;
      if(i>60)throw new Error('PostgreSQL de teste não ficou pronto');
      await new Promise(resolve=>setTimeout(resolve,500));
    }
    url=`postgres://postgres:test@127.0.0.1:${port}/conecta_test`;
    // A porta TCP publicada só fica pronta após o servidor temporário de inicialização.
    for(let attempt=0;;attempt++){
      const client=new pg.Client({connectionString:url,connectionTimeoutMillis:2000});
      try{await client.connect();await client.query('SELECT 1');break;}
      catch(error){if(attempt>=60)throw error;await new Promise(resolve=>setTimeout(resolve,500));}
      finally{await client.end().catch(()=>{});}
    }
  }
  const code=await new Promise((resolve,reject)=>{
    // Lista explícita: Node no Windows interpreta o diretório como um módulo.
    const tests=readdirSync('apps/api/test').filter(name=>name.endsWith('.test.js')).sort().map(name=>`apps/api/test/${name}`);
    const child=spawn(process.execPath,['--test','--test-concurrency=1',...tests],{
      stdio:'inherit',
      env:{...process.env,DATABASE_URL:url,AUTH_RATE_LIMIT_PEPPER:'test',LOG_LEVEL:'silent'}
    });
    child.once('error',reject);
    child.once('exit',resolve);
  });
  process.exitCode=code;
}finally{
  if(started)spawnSync('docker',['rm','-f',container],{stdio:'ignore'});
}
