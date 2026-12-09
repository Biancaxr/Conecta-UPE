import {badRequest} from '../http-error.js';
import {personTypes,personStages} from '../people/rules.js';
import {advancedFilters,expandedRecipients} from './audience.js';

export const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text=value=>typeof value==='string'?value.trim():'';
export const campaignStatuses={draft:'Rascunho',scheduled:'Programada',processing:'Em processamento',completed:'Concluída',cancelled:'Cancelada',failed:'Falhou'};

export function cleanCampaign(input={}){
  if(!input||typeof input!=='object'||Array.isArray(input))throw badRequest('Dados da campanha inválidos.');
  for(const key of ['title','subject','body','template','channel','scope','stage','course','period']){
    if(input[key]!==undefined&&typeof input[key]!=='string')throw badRequest('Os campos da campanha devem ser texto.');
  }
  const c={title:text(input?.title),subject:text(input?.subject),body:text(input?.body),template:text(input?.template)||'general',
    channel:text(input?.channel)||'E-mail',scope:text(input?.scope)||'Todos',stage:text(input?.stage)||'Todas',
    course:text(input?.course)||'Todos',period:text(input?.period)};
  if(!c.title||!c.subject||!c.body)throw badRequest('Preencha nome, assunto e mensagem.');
  if(/[\r\n]/.test(c.subject))throw badRequest('O assunto deve ocupar uma única linha.');
  if(c.title.length>100||c.subject.length>180||c.body.length>5000||c.course.length>100)throw badRequest('Revise o tamanho dos campos.');
  if(!['general','birthday','anniversary','alumni'].includes(c.template))throw badRequest('Modelo inválido.');
  if(c.channel!=='E-mail')throw badRequest('O piloto aceita apenas e-mail na caixa de saída interna.');
  if(!['Todos',...personTypes].includes(c.scope)||!['Todas',...personStages].includes(c.stage))throw badRequest('Público inválido.');
  if(c.period&&!/^(?:[1-9]|1\d|20)$/.test(c.period))throw badRequest('Informe um período de 1 a 20.');
  if(input?.recipientIds!==undefined){
    if(!Array.isArray(input.recipientIds)||input.recipientIds.length>5000||input.recipientIds.some(id=>typeof id!=='string'||!uuid.test(id)))throw badRequest('Seleção de destinatários inválida.');
    c.recipientIds=[...new Set(input.recipientIds)];
  }
  return {...c,...advancedFilters(input)};
}

export function campaignFilters(c){
  return {scope:c.scope,stage:c.stage,course:c.course,period:c.period,...advancedFilters(c),...(c.recipientIds?{recipientIds:c.recipientIds}:{})};
}

export const personalize=(message,name)=>message.replaceAll('{{primeiro_nome}}',()=>name.trim().split(/\s+/)[0]||'');

/** Mesma elegibilidade de domain/people.ts, com deduplicação do endereço e exclusão de arquivados. */
export async function recipients(db,filters,limit=50){
  if(filters.audiences)return expandedRecipients(db,filters,limit);
  const {scope='Todos',stage='Todas',course='Todos',period='',recipientIds=null}=filters;
  const {rows}=await db.query(`WITH eligible AS (
    SELECT p.id,p.name,lower(CASE WHEN journey_stage='Egresso' THEN personal_email ELSE COALESCE(institutional_email,personal_email) END) AS destination
    FROM people p WHERE archived_at IS NULL AND communication_consent
      AND ($1='Todos' OR relationship_type=$1) AND ($2='Todas' OR journey_stage=$2)
      AND ($3='Todos' OR course_or_department=$3) AND ($4='' OR academic_period::text=$4)
      AND ($5::uuid[] IS NULL OR id=ANY($5))
  ), unique_contacts AS (
    SELECT DISTINCT ON (destination) id,name,destination FROM eligible WHERE destination IS NOT NULL AND destination<>'' ORDER BY destination,id
  ) SELECT *,count(*) OVER()::int AS total FROM unique_contacts ORDER BY destination,id LIMIT $6`,[scope,stage,course,period,recipientIds,limit]);
  return {items:rows.map(({total,...row})=>row),total:rows[0]?.total||0};
}
