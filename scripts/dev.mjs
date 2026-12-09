import {spawn} from 'node:child_process';

// React na raiz; por padrão, usa a API do Docker já publicado na porta 4173.
const child=spawn(process.execPath,[process.env.npm_execpath,'run','dev','--workspace','@crm/web','--',...process.argv.slice(2)],{
  stdio:'inherit',
  env:{...process.env,WEB_BASE:process.env.WEB_BASE||'/',API_TARGET:process.env.API_TARGET||'http://127.0.0.1:4173',API_KEEP_PREFIX:process.env.API_KEEP_PREFIX||(process.env.API_TARGET?'0':'1')}
});
child.on('error',error=>{console.error(error.message);process.exitCode=1;});
child.on('exit',code=>{process.exitCode=code??1;});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal));
