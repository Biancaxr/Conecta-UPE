import {spawn} from 'node:child_process';
import process from 'node:process';

const root=new URL('../',import.meta.url);
const baseUrl=process.env.QA_BASE_URL||'http://127.0.0.1:4174';
let server;

async function serverAvailable(){
  try{
    const response=await fetch(baseUrl);
    return response.ok;
  }catch{return false;}
}

async function waitForServer(){
  for(let attempt=0;attempt<40;attempt++){
    try{
      const response=await fetch(baseUrl);
      if(response.ok)return;
    }catch{}
    await new Promise(resolve=>setTimeout(resolve,250));
  }
  throw new Error('Preview server did not become ready');
}

async function run(script){
  await new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,[script],{cwd:root,stdio:'inherit',env:{...process.env,BASE_URL:baseUrl}});
    child.once('error',reject);
    child.once('exit',code=>code===0?resolve():reject(new Error(`${script} exited with code ${code}`)));
  });
}

try{
  if(!await serverAvailable()){
    const port=new URL(baseUrl).port||'4174';
    server=spawn(process.execPath,['preview.mjs'],{cwd:root,stdio:['ignore','pipe','inherit'],env:{...process.env,PORT:port}});
    server.stdout.pipe(process.stdout);
  }
  await waitForServer();
  for(const script of ['qa.mjs','qa-experience.mjs','qa-calendar.mjs','qa-profiles.mjs'])await run(script);
}finally{
  server?.kill('SIGTERM');
}
