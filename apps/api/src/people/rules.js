/**
 * Regras do cadastro de pessoas, com as mesmas mensagens do app atual (dist/app.js) e do
 * app novo (apps/web/src/domain/community.ts). A API é a autoridade: a tela valida antes só
 * para responder mais rápido.
 */
export const personTypes=['Discente','Docente','Servidor'];
export const personStages=['Pré-ingresso','Vínculo ativo','Pós-graduação','Egresso'];
export const employmentOptions=['Empregado','Empreendendo','Em busca de oportunidade','Estudando','Não informado'];

const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const datePattern=/^\d{4}-\d{2}-\d{2}$/;

const text=value=>typeof value==='string'?value.trim():value==null?'':String(value).trim();

export function today(){
  const d=new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

export function validDate(value){
  if(!datePattern.test(value))return false;
  const parsed=new Date(value+'T12:00:00Z');
  return !Number.isNaN(parsed.getTime())&&parsed.toISOString().slice(0,10)===value;
}

/** Normaliza a entrada (texto aparado, campos vazios como ''). */
export function cleanPerson(input={}){
  return {
    name:text(input.name),
    type:text(input.type),
    stage:text(input.stage),
    course:text(input.course),
    period:text(input.period),
    email:text(input.email).toLowerCase(),
    personal:text(input.personal).toLowerCase(),
    phone:text(input.phone),
    birthday:text(input.birthday),
    joined:text(input.joined),
    employment:text(input.employment),
    notes:typeof input.notes==='string'?input.notes:'',
    consent:input.consent===true
  };
}

/** Primeiro problema encontrado, ou `undefined`. Duplicidade de e-mail é verificada no banco. */
export function personError(p){
  if(!p.name)return 'Informe o nome da pessoa.';
  if(p.name.length>100)return 'O nome deve ter até 100 caracteres.';
  if(!personTypes.includes(p.type))return 'Selecione um tipo de vínculo válido.';
  if(!personStages.includes(p.stage))return 'Selecione uma etapa da jornada válida.';
  if(!p.course)return 'Informe o curso ou setor.';
  if(p.course.length>100)return 'O curso ou setor deve ter até 100 caracteres.';
  if(p.period&&!(/^\d+$/.test(p.period)&&+p.period>=1&&+p.period<=20))return 'Informe um período de 1 a 20.';
  if(!p.email&&!p.personal)return 'Preencha pelo menos um e-mail de contato.';
  for(const email of [p.email,p.personal])if(email&&(email.length>150||!emailPattern.test(email)))return `Informe um e-mail válido: ${email}`;
  if(p.stage==='Egresso'&&!p.personal)return 'Para um egresso, informe o e-mail pessoal para manter o vínculo.';
  if(p.phone.length>30)return 'O telefone deve ter até 30 caracteres.';
  for(const [label,value] of [['nascimento',p.birthday],['ingresso',p.joined]]){
    if(!value)continue;
    if(!validDate(value))return `Data de ${label} inválida.`;
    if(value>today())return `A data de ${label} não pode ser futura.`;
  }
  if(p.employment&&!employmentOptions.includes(p.employment))return 'Selecione uma situação profissional válida.';
  if(p.notes.length>1500)return 'As observações devem ter até 1.500 caracteres.';
  return undefined;
}

export const duplicateEmailMessage='Este e-mail já pertence a outra pessoa cadastrada.';
