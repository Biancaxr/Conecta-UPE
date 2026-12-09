import type { ConectaState } from '@/data/schema';
import { shortDate, today as todayIso } from './dates';
import { overdueTasks } from './people';

export type SignalTone = 'red' | 'blue' | 'mint' | 'violet';

/** Sinal de cuidado exibido no Início e no modo foco. */
export interface Signal {
  key: string;
  tone: SignalTone;
  label: string;
  title: string;
  context: string;
  /** Critério que gerou o sinal, mostrado no botão de contexto. */
  reason: string;
  action: 'task-edit' | 'person-edit' | 'moment-campaign' | 'ticket';
  id?: string;
  cta: string;
  icon: 'tasks' | 'people' | 'gift' | 'notices';
}

/** Mesma regra de `communitySignals` em dist/experience.js. */
export function communitySignals(state: ConectaState, today: string = todayIso()): Signal[] {
  const signals: Signal[] = [];

  for (const t of overdueTasks(state.tasks, today)) {
    signals.push({
      key: 'task-' + t.id,
      tone: 'red',
      label: 'PRAZO VENCIDO',
      title: t.title,
      context: `${t.owner} · prazo ${shortDate(t.due)}`,
      reason: 'Processo em aberto com prazo anterior a hoje.',
      action: 'task-edit',
      id: t.id,
      cta: 'Atualizar processo',
      icon: 'tasks',
    });
  }

  for (const p of state.people.filter((person) => !person.personal)) {
    signals.push({
      key: 'contact-' + p.id,
      tone: 'blue',
      label: 'CADASTRO INCOMPLETO',
      title: 'E-mail pessoal não informado',
      context: `${p.name} está sem e-mail pessoal.`,
      reason: 'O cadastro não tem um contato pessoal para manter o relacionamento após o vínculo.',
      action: 'person-edit',
      id: p.id,
      cta: 'Completar contato',
      icon: 'people',
    });
  }

  const birthdays = state.people.filter((p) => p.consent && p.birthday?.slice(5) === today.slice(5));
  if (birthdays.length) {
    signals.push({
      key: 'birthday',
      tone: 'mint',
      label: 'ANIVERSÁRIOS DO DIA',
      title: `${birthdays.length} ${birthdays.length === 1 ? 'aniversariante identificado' : 'aniversariantes identificados'}`,
      context: birthdays.map((p) => p.name.split(' ')[0]).join(', ') + ' · hoje',
      reason: 'Data de nascimento coincide com o dia e o mês atuais e comunicação está autorizada.',
      action: 'moment-campaign',
      cta: 'Preparar mensagem',
      icon: 'gift',
    });
  }

  for (const t of state.tickets.filter((ticket) => ticket.status !== 'Resolvido').slice(0, 3)) {
    signals.push({
      key: 'ticket-' + t.id,
      tone: 'violet',
      label: 'ATENDIMENTO PENDENTE',
      title: t.title,
      context: `${t.requester} · ${t.category}`,
      reason: 'Solicitação registrada ainda sem resolução.',
      action: 'ticket',
      id: t.id,
      cta: 'Abrir atendimento',
      icon: 'notices',
    });
  }

  return signals;
}
