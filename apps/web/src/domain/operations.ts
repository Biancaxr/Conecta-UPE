import type { CalendarEvent, ConectaState, Notice, Task, Ticket } from '@/data/schema';
import { appendAudit, resolveContext, RuleError, type ChangeContext } from './audit';
import { dateLabel, normalize } from './dates';

/**
 * Regras de Processos, Atendimento, Canal UPE e eventos do Calendário, portadas de
 * dist/app.js, dist/calendar.js e dist/profiles.js. As funções alteram `state`.
 */

export const taskStatuses = ['A fazer', 'Em andamento', 'Concluído'] as const;
export const taskPriorities = ['Alta', 'Média', 'Baixa'] as const;
/** Setores que podem ser responsáveis (além das pessoas da equipe). */
export const taskGroups = ['Equipe de RH', 'Escolaridade', 'Comunicação', 'Coordenação'] as const;
export const ticketStatuses = ['Aberto', 'Em atendimento', 'Resolvido'] as const;
export const ticketCategories = ['Cadastro', 'Vida acadêmica', 'Comunicação', 'Egressos', 'Institucional'] as const;

const trim = <T extends object>(input: T): T =>
  Object.fromEntries(Object.entries(input).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])) as T;

// ——— Processos ———

export interface TaskInput {
  title: string;
  /** Nome do responsável (pessoa da equipe ou setor). */
  owner: string;
  /** Id da pessoa da equipe; vazio quando o responsável é um setor. */
  ownerId: string;
  due: string;
  priority: string;
  status: string;
  personId: string;
  description: string;
}

/** Cria ou edita um processo (`task-form`). O cadastro é substituído pelos campos do formulário. */
export function saveTask(state: ConectaState, input: TaskInput, id?: string, ctx: ChangeContext = {}): Task {
  const d = trim(input);
  if (!d.title) throw new RuleError('Informe o título do processo.');
  const { newId } = resolveContext(ctx);
  const old = id ? state.tasks.find((t) => t.id === id) : undefined;
  const item: Task = { ...d, id: id || newId() };
  if (old) state.tasks[state.tasks.indexOf(old)] = item;
  else state.tasks.unshift(item);
  appendAudit(state, old ? 'Processo atualizado' : 'Processo criado', `${item.title} · ${item.owner} · ${item.status}`, item.personId, ctx);
  return item;
}

/** Muda a etapa pelo seletor do quadro (`task-status`). */
export function changeTaskStatus(state: ConectaState, id: string, status: string, ctx: ChangeContext = {}): Task {
  const task = state.tasks.find((t) => t.id === id);
  if (!task) throw new RuleError('Processo não encontrado.');
  const old = task.status;
  task.status = status;
  appendAudit(state, 'Etapa de processo alterada', `${task.title}: ${old} → ${task.status}`, task.personId, ctx);
  return task;
}

// ——— Atendimento ———

export interface TicketInput {
  title: string;
  requester: string;
  category: string;
}

/** Registra uma dúvida (`ticket-form`). */
export function createTicket(state: ConectaState, input: TicketInput, ctx: ChangeContext = {}): Ticket {
  const d = trim(input);
  if (!d.title || !d.requester) throw new RuleError('Informe o assunto e o solicitante.');
  const { now, newId } = resolveContext(ctx);
  const ticket: Ticket = { ...d, id: newId(), status: 'Aberto', answer: '', createdAt: now.toISOString() };
  state.tickets.unshift(ticket);
  appendAudit(state, 'Dúvida registrada', `${d.title} · ${d.requester}`, '', ctx);
  return ticket;
}

/** Atualiza situação e resposta (`ticket-update`). Só conclui com resposta registrada. */
export function updateTicket(state: ConectaState, id: string, input: { status: string; answer: string }, ctx: ChangeContext = {}): Ticket {
  const d = trim(input);
  const ticket = state.tickets.find((t) => t.id === id);
  if (!ticket) throw new RuleError('Atendimento não encontrado.');
  if (d.status === 'Resolvido' && !d.answer) throw new RuleError('Registre uma orientação antes de concluir o atendimento.');
  Object.assign(ticket, d);
  appendAudit(state, 'Atendimento atualizado', `${ticket.title} · ${ticket.status}`, '', ctx);
  return ticket;
}

/** Orientações pesquisáveis da Central de atendimento (conteúdo do app atual). */
export const faqs: Array<{ question: string; category: string; answer: string }> = [
  {
    question: 'Como atualizar meus dados de contato?',
    category: 'Cadastro',
    answer:
      'No módulo Comunidade, abra seu perfil e selecione “Editar cadastro”. Mantenha o e-mail pessoal atualizado: ele permite continuar o contato mesmo após o encerramento do e-mail institucional. Na operação real, a equipe deverá validar alterações e preferências de comunicação.',
  },
  {
    question: 'Onde encontro orientações para matrícula?',
    category: 'Vida acadêmica',
    answer:
      'Consulte a escolaridade do seu campus e os editais vigentes. O CRM permite registrar uma dúvida com responsável e acompanhar sua resposta. A documentação e os prazos devem ser confirmados com o setor responsável.',
  },
  {
    question: 'Como continuo recebendo informações após a graduação?',
    category: 'Egressos',
    answer:
      'O cadastro permanece na etapa Egresso e conserva os contatos pessoais. Confirme sua preferência de comunicação e atualize sua situação profissional para receber mensagens pertinentes à sua trajetória.',
  },
  {
    question: 'Como evito enviar informações ao público errado?',
    category: 'Comunicação',
    answer:
      'Ao criar uma campanha, filtre o tipo de vínculo, etapa da jornada, curso e período. Confira os destinatários na prévia. A seleção considera a preferência de comunicação e a disponibilidade de e-mail.',
  },
  {
    question: 'Como acompanho uma solicitação administrativa?',
    category: 'Processos',
    answer:
      'Abra Processos e tarefas, localize a demanda e acompanhe o responsável, o prazo e a etapa. Consulte as alterações no próprio registro do processo.',
  },
  {
    question: 'Onde encontro documentos oficiais da UPE?',
    category: 'Institucional',
    answer:
      'Acesse a página oficial de documentos institucionais da UPE para consultar o Guia do Estudante e os manuais de gestão de pessoas. Confira sempre a versão vigente com o campus.',
  },
];

export const filterFaqs = (query: string) => faqs.filter((f) => normalize([f.question, f.category, f.answer].join(' ')).includes(normalize(query)));

// ——— Canal UPE ———

export interface NoticeInput {
  title: string;
  scope: string;
  body: string;
}

/** Cria ou edita um comunicado (`notice-form`). */
export function saveNotice(state: ConectaState, input: NoticeInput, id?: string, ctx: ChangeContext = {}): Notice {
  const d = trim(input);
  if (!d.title || !d.body) throw new RuleError('Preencha o título e o conteúdo.');
  const { now, newId } = resolveContext(ctx);
  const old = id ? state.notices.find((n) => n.id === id) : undefined;
  const item: Notice = { ...old, ...d, id: id || newId(), createdAt: old?.createdAt || now.toISOString() };
  if (old) state.notices[state.notices.indexOf(old)] = item;
  else state.notices.unshift(item);
  appendAudit(state, old ? 'Comunicado atualizado' : 'Comunicado salvo no mural', `${item.title} · ${item.scope}`, '', ctx);
  return item;
}

/** Comunicados de um público: os dele e os de toda a comunidade (`noticesPage`). */
export const noticesFor = <T extends { scope: string }>(notices: T[], scope: string) => notices.filter((n) => scope === 'Todos' || n.scope === scope || n.scope === 'Todos');

// ——— Eventos do calendário ———

export interface CalendarEventInput {
  title: string;
  date: string;
  owner: string;
  ownerId: string;
  time: string;
  endTime: string;
  location: string;
  personId: string;
  description: string;
}

/** Primeira regra violada no formulário de evento, ou `undefined`. */
export function calendarEventRuleError(input: CalendarEventInput): string | undefined {
  const d = trim(input);
  if (!d.title || !d.date || !d.owner) return 'Preencha título, data e responsável.';
  if (d.endTime && !d.time) return 'Informe o horário de início ou deixe os dois horários vazios.';
  if (d.endTime && d.endTime <= d.time) return 'O término deve ser posterior ao início no mesmo dia.';
  return undefined;
}

/** Cria ou edita um evento (`calendar-event-form`). */
export function saveCalendarEvent(state: ConectaState, input: CalendarEventInput, id?: string, ctx: ChangeContext = {}): CalendarEvent {
  const error = calendarEventRuleError(input);
  if (error) throw new RuleError(error);
  const d = trim(input);
  const { now, newId } = resolveContext(ctx);
  const events = (state.calendarEvents ??= []);
  const old = id ? events.find((e) => e.id === id) : undefined;
  const item: CalendarEvent = { ...old, ...d, id: old?.id || newId(), createdAt: (old?.createdAt as string | undefined) || now.toISOString() };
  if (old) events[events.indexOf(old)] = item;
  else events.push(item);
  appendAudit(state, old ? 'Evento atualizado' : 'Evento cadastrado', `${item.title} · ${dateLabel(item.date)} · ${item.owner}`, item.personId as string, ctx);
  return item;
}

export function deleteCalendarEvent(state: ConectaState, id: string, ctx: ChangeContext = {}) {
  const event = state.calendarEvents?.find((e) => e.id === id);
  if (!event) throw new RuleError('Evento não encontrado.');
  state.calendarEvents = state.calendarEvents!.filter((e) => e.id !== id);
  appendAudit(state, 'Evento excluído', event.title, '', ctx);
}
