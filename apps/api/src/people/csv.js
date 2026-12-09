/**
 * Leitura do CSV de pessoas. Aceita o arquivo exportado pelo próprio Conecta
 * (ponto e vírgula, aspas, BOM e apóstrofo de proteção contra fórmulas) e também vírgula.
 */
export const csvColumns={
  'nome':'name',
  'vinculo':'type',
  'etapa':'stage',
  'curso / setor':'course',
  'curso':'course',
  'periodo':'period',
  'e-mail institucional':'email',
  'e-mail pessoal':'personal',
  'telefone':'phone',
  'nascimento':'birthday',
  'ingresso':'joined',
  'situacao profissional':'employment',
  'receber comunicacoes':'consent',
  'observacoes':'notes'
};

const normalizeHeader=value=>value.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();

/** Divide o texto em linhas e campos, respeitando aspas. */
export function parseCsv(text){
  const source=text.replace(/^﻿/,'');
  const firstLine=source.split(/\r?\n/,1)[0]||'';
  const delimiter=(firstLine.match(/;/g)||[]).length>=(firstLine.match(/,/g)||[]).length?';':',';
  const rows=[];
  let row=[],field='',quoted=false;
  for(let i=0;i<source.length;i++){
    const c=source[i];
    if(quoted){
      if(c==='"'&&source[i+1]==='"'){field+='"';i++;}
      else if(c==='"')quoted=false;
      else field+=c;
    }else if(c==='"')quoted=true;
    else if(c===delimiter){row.push(field);field='';}
    else if(c==='\n'||c==='\r'){
      if(c==='\r'&&source[i+1]==='\n')i++;
      row.push(field);rows.push(row);row=[];field='';
    }else field+=c;
  }
  if(field!==''||row.length){row.push(field);rows.push(row);}
  return rows.filter(r=>r.some(value=>value.trim()!==''));
}

/** Converte o CSV em objetos com os campos do cadastro e o número da linha no arquivo. */
export function csvToPeople(text){
  const [header,...rows]=parseCsv(text);
  if(!header)return {error:'O arquivo está vazio.'};
  const fields=header.map(h=>csvColumns[normalizeHeader(h)]);
  if(!fields.includes('name'))return {error:'A primeira linha precisa ter os títulos das colunas, incluindo "Nome".'};
  const people=rows.map((values,index)=>{
    const person={};
    fields.forEach((field,i)=>{
      if(!field)return;
      // O Conecta protege fórmulas com apóstrofo ao exportar; desfaz ao importar.
      let value=(values[i]??'').replace(/^'(?=\s*[=+\-@])/,'');
      person[field]=value;
    });
    if('consent' in person)person.consent=/^(sim|s|true|1)$/i.test(person.consent.trim());
    else person.consent=false;
    if(person.employment==='')delete person.employment;
    return {line:index+2,input:person};
  });
  return {people};
}
