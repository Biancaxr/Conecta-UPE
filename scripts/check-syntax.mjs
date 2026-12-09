/** Verifica a sintaxe de todos os .js do app atual, da API, do worker e do pacote de banco. */
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const roots=['dist','apps/api/src','apps/api/test','apps/worker/src','packages/database/src'];
const files=roots.flatMap(function walk(dir){
  return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    const full=path.join(dir,entry.name);
    return entry.isDirectory()?walk(full):/\.(m?js)$/.test(entry.name)?[full]:[];
  });
});
let failed=0;
for(const file of files){
  const result=spawnSync(process.execPath,['--check',file],{stdio:'inherit'});
  if(result.status!==0)failed++;
}
console.log(`Sintaxe verificada em ${files.length} arquivos${failed?`, ${failed} com erro`:''}.`);
process.exitCode=failed?1:0;
