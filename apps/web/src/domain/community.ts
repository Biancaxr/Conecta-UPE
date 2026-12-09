import type { ConectaState, Person } from '@/data/schema';
import { appendAudit, resolveContext, RuleError, type ChangeContext } from './audit';
import { normalize } from './dates';

export const courses = ['Sistemas de Informação', 'Administração', 'Pedagogia', 'Gestão de Pessoas'] as const;
export const employmentOptions = ['Empregado', 'Empreendendo', 'Em busca de oportunidade', 'Estudando', 'Não informado'] as const;

/** Campos do formulário de pessoa (todos texto, como no app atual, mais o consentimento). */
export interface PersonInput {
  name: string;
  type: string;
  stage: string;
  course: string;
  period: string;
  email: string;
  personal: string;
  phone: string;
  birthday: string;
  joined: string;
  employment: string;
  notes: string;
  consent: boolean;
}

export const emptyPersonInput = (): PersonInput => ({
  name: '',
  type: 'Discente',
  stage: 'Pré-ingresso',
  course: 'Sistemas de Informação',
  period: '',
  email: '',
  personal: '',
  phone: '',
  birthday: '',
  joined: '',
  employment: 'Não informado',
  notes: '',
  consent: true,
});

export function personToInput(p: Person): PersonInput {
  return {
    name: p.name,
    type: p.type,
    stage: p.stage,
    course: p.course ?? '',
    period: p.period ?? '',
    email: p.email ?? '',
    personal: p.personal ?? '',
    phone: p.phone ?? '',
    birthday: p.birthday ?? '',
    joined: p.joined ?? '',
    employment: p.employment || 'Não informado',
    notes: p.notes ?? '',
    consent: p.consent,
  };
}

/** Primeira regra violada, na mesma ordem do app atual; `undefined` se estiver tudo certo. */
export function personRuleError(state: ConectaState, input: PersonInput, id?: string): string | undefined {
  const d = trimInput(input);
  if (!d.name) return 'Informe o nome da pessoa.';
  if (!d.email && !d.personal) return 'Preencha pelo menos um e-mail de contato.';
  const duplicate = state.people.some(
    (p) =>
      p.id !== id &&
      ((d.email && normalize(p.email) === normalize(d.email)) || (d.personal && normalize(p.personal) === normalize(d.personal))),
  );
  if (duplicate) return 'Este e-mail já pertence a outra pessoa cadastrada.';
  if (d.stage === 'Egresso' && !d.personal) return 'Para um egresso, informe o e-mail pessoal para manter o vínculo.';
  return undefined;
}

function trimInput(input: PersonInput): PersonInput {
  const out = { ...input };
  for (const key of Object.keys(out) as (keyof PersonInput)[]) {
    const value = out[key];
    if (typeof value === 'string') (out as Record<string, unknown>)[key] = value.trim();
  }
  return out;
}

/**
 * Cria ou atualiza uma pessoa, registra o histórico do vínculo e a auditoria.
 * Mesmo comportamento do formulário `person-form` em dist/app.js. Altera `state`.
 */
export function savePerson(state: ConectaState, input: PersonInput, id?: string, ctx: ChangeContext = {}): Person {
  const error = personRuleError(state, input, id);
  if (error) throw new RuleError(error);
  const { now, newId } = resolveContext(ctx);
  const { consent, ...fields } = trimInput(input);
  const old = id ? state.people.find((p) => p.id === id) : undefined;
  const stageChanged = !!old && old.stage !== fields.stage;
  const item: Person = { ...old, ...fields, consent, id: old?.id ?? id ?? newId(), history: [...(old?.history ?? [])] };
  item.history!.push({
    at: now.toISOString(),
    text: stageChanged
      ? `Jornada atualizada: ${old!.stage} → ${fields.stage}`
      : old
        ? 'Dados de contato e relacionamento atualizados'
        : 'Cadastro de relacionamento criado',
  });
  if (old) state.people[state.people.indexOf(old)] = item;
  else state.people.push(item);
  appendAudit(state, old ? 'Cadastro atualizado' : 'Pessoa cadastrada', `${item.name}${stageChanged ? `: ${old!.stage} → ${item.stage}` : ''}`, item.id, ctx);
  return item;
}

/** Situação do contato pessoal mostrada na tabela. */
export const contactStatus = (p: Person) => (p.personal ? 'Atualizado' : 'Pendente');
