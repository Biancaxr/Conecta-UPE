import type { ConectaState } from '@/data/schema';
import { dayOffset, today } from '@/domain/dates';
import { loadLegacy } from './legacy';

/** Dados de exemplo exatamente como o app atual os cria numa primeira visita. */
export async function legacySeed(): Promise<ConectaState> {
  const legacy = loadLegacy();
  const state = JSON.parse(JSON.stringify(legacy.state)) as ConectaState;
  await legacy.close();
  return state;
}

/** Dados de exemplo com casos de borda acrescentados. */
export async function edgeState(): Promise<ConectaState> {
  const state = await legacySeed();
  const year = Number(today().slice(0, 4));
  state.people.push(
    {
      id: 'e1', name: 'Érica Ñúñez de Araújo', type: 'Servidor', stage: 'Vínculo ativo', course: 'Gestão de Pessoas',
      period: '', email: '', personal: 'erica@example.com', phone: '', birthday: '2000-02-29', joined: `${year - 3}-02-29`,
      employment: '', consent: true, notes: '=SOMA(A1)', history: [],
    },
    {
      id: 'e2', name: 'Otávio "Tavinho" Lima', type: 'Discente', stage: 'Egresso', course: 'Pedagogia', period: '',
      email: 'otavio@exemplo.upe.br', personal: '', phone: '(81) 90000-9999', birthday: today(), joined: '2019-08-01',
      employment: 'Empregado', consent: true, notes: '', history: [],
    },
    {
      id: 'e3', name: 'Sem Consentimento', type: 'Docente', stage: 'Vínculo ativo', course: 'Administração', period: '',
      email: 'sc@exemplo.upe.br', personal: 'sc@example.com', phone: '(81) 90000-1111', birthday: today(), joined: `${year - 1}-01-10`,
      employment: '', consent: false, notes: '', history: [],
    },
  );
  state.tasks.push({ id: 'e-t1', title: 'Concluído atrasado', owner: 'RH', personId: '', due: dayOffset(-10), priority: 'Alta', status: 'Concluído', description: '' });
  state.tickets.push(
    { id: 'e-q1', title: 'Terceiro', requester: 'A', category: 'Cadastro', status: 'Aberto', answer: '', createdAt: '' },
    { id: 'e-q2', title: 'Quarto (não deve aparecer)', requester: 'B', category: 'Cadastro', status: 'Aberto', answer: '', createdAt: '' },
    { id: 'e-q3', title: 'Resolvido', requester: 'C', category: 'Cadastro', status: 'Resolvido', answer: 'ok', createdAt: '' },
  );
  state.campaigns.push(
    { id: 'e-c1', title: 'WhatsApp, vírgula; e acento', template: 'general', scope: 'Todos', stage: 'Todas', course: 'Todos', period: '', subject: '', body: '', status: 'Programada', date: dayOffset(2), channel: 'WhatsApp', createdAt: '' },
    { id: 'e-c2', title: 'Egressos', template: 'general', scope: 'Discente', stage: 'Egresso', course: 'Todos', period: '', subject: '', body: '', status: 'Programada', date: dayOffset(0), channel: 'E-mail', createdAt: '' },
    { id: 'e-c3', title: 'Período 1 SI', template: 'general', scope: 'Discente', stage: 'Todas', course: 'Sistemas de Informação', period: '1', subject: '', body: '', status: 'Rascunho', date: dayOffset(0), channel: 'E-mail', createdAt: '' },
  );
  state.calendarEvents = [
    { id: 'ev1', title: 'Reunião, com vírgula; e ponto e vírgula', date: dayOffset(1), time: '14:30', endTime: '15:30', owner: 'Comunicação', location: 'Sala 2 \\ bloco A', description: 'Linha 1\nLinha 2' },
    { id: 'ev2', title: 'Dia inteiro com um título bem longo para forçar a quebra de linha do arquivo ics acima de 75 bytes ção', date: dayOffset(1), time: '', owner: '', location: '', description: '' },
    { id: 'ev3', title: 'Antes', date: dayOffset(1), time: '09:00', owner: 'RH', location: '', description: '' },
  ];
  return state;
}
