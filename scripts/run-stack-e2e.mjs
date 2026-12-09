/**
 * Sobe um stack Docker descartável (projeto conecta-e2e, porta 4199, banco próprio), cria o
 * administrador, roda e2e/pilot-api.spec.ts contra ele e apaga tudo no final.
 * Não toca no stack de desenvolvimento (projeto upe-conecta).
 */
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import process from 'node:process';

const project='conecta-e2e';
const port=process.env.E2E_STACK_PORT||'4199';
const adminPassword=randomBytes(12).toString('base64url');
const env={
  ...process.env,
  WEB_PORT:port,
  MAIL_MODE:'test',CENTRAL_EMAIL:'central@example.test',PUBLIC_BASE_URL:'',MAIL_TEST_FAIL_ONCE:'pessoa1@example.test',
  POSTGRES_PASSWORD:randomBytes(16).toString('hex'),
  AUTH_RATE_LIMIT_PEPPER:randomBytes(16).toString('hex'),
  BOOTSTRAP_ADMIN_NAME:'Administrador do E2E',
  BOOTSTRAP_ADMIN_EMAIL:'admin@e2e.test',
  BOOTSTRAP_ADMIN_PASSWORD:adminPassword
};
const compose=(...args)=>spawnSync('docker',['compose','-p',project,...args],{stdio:'inherit',env});

let status=1;
try{
  if(compose('up','--build','-d','--wait').status!==0)throw new Error('O stack não subiu.');
  if(compose('run','--rm','api','node','apps/api/src/bootstrap-admin.js').status!==0)throw new Error('Não foi possível criar o administrador.');
  // Confere também a porta publicada no host, além dos health checks internos do Docker.
  for(let attempt=0;;attempt++){
    try{
      const response=await fetch(`http://127.0.0.1:${port}/api/ready`,{signal:AbortSignal.timeout(2000)});
      if(response.ok)break;
    }catch{}
    if(attempt>=30)throw new Error('A API não respondeu pela porta publicada do stack.');
    await new Promise(resolve=>setTimeout(resolve,250));
  }
  status=(process.env.E2E_PRESENTATION_ONLY||process.env.E2E_CENTRAL_ONLY||process.env.E2E_PORTAL_ONLY)?0:(spawnSync(process.execPath,['node_modules/@playwright/test/cli.js','test','apps/web/e2e/pilot-api.spec.ts','--config','apps/web/playwright.config.ts','--reporter=line'],{
    stdio:'inherit',
    env:{...env,E2E_STACK_URL:`http://127.0.0.1:${port}`,E2E_ADMIN_EMAIL:'admin@e2e.test',E2E_ADMIN_PASSWORD:adminPassword}
  }).status??1);
  if(status===0){
    if(compose('run','--rm','api','npm','run','db:seed').status!==0)throw new Error('Não foi possível preparar a apresentação.');
    status=(process.env.E2E_CENTRAL_ONLY||process.env.E2E_PORTAL_ONLY)?0:(spawnSync(process.execPath,['node_modules/@playwright/test/cli.js','test','apps/web/e2e/presentation.spec.ts','--config','apps/web/playwright.config.ts','--reporter=line'],{
      stdio:'inherit',env:{...env,E2E_STACK_URL:`http://127.0.0.1:${port}`,E2E_ADMIN_EMAIL:'admin@e2e.test',E2E_ADMIN_PASSWORD:adminPassword}
    }).status??1);
  }
  if(status===0){
    status=spawnSync(process.execPath,['node_modules/@playwright/test/cli.js','test',...(process.env.E2E_PORTAL_ONLY?[]:['apps/web/e2e/central.spec.ts']),'apps/web/e2e/portal.spec.ts','--config','apps/web/playwright.config.ts','--reporter=line'],{
      stdio:'inherit',env:{...env,E2E_STACK_URL:`http://127.0.0.1:${port}`,E2E_ADMIN_EMAIL:'admin@e2e.test',E2E_ADMIN_PASSWORD:adminPassword}
    }).status??1;
  }
}catch(error){
  console.error(error.message);
}finally{
  if(!process.env.KEEP_STACK)compose('down','-v','--remove-orphans');
}
process.exitCode=status;
