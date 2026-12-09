/** Processos, Atendimento, Canal UPE e eventos: mesmo resultado que os formulários do app atual. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { ConectaState } from '@/data/schema';
import {
  changeTaskStatus,
  createTicket,
  deleteCalendarEvent,
  saveCalendarEvent,
  saveNotice,
  saveTask,
  updateTicket,
  type CalendarEventInput,
  type TaskInput,
} from '@/domain/operations';
import { dayOffset } from '@/domain/dates';
import { expectSameOutcome } from './compare';
import { legacySeed } from './fixtures';

let seed: ConectaState;
beforeAll(async () => {
  seed = await legacySeed();
});

describe('processos', () => {
  const base = (): TaskInput => ({
    title: 'Acompanhamento de matrícula',
    owner: 'Escolaridade',
    ownerId: '',
    due: dayOffset(3),
    priority: 'Alta',
    status: 'A fazer',
    personId: 'p1',
    description: 'Conferir documentos.',
  });

  it('cria processo para um setor', async () => {
    const input = base();
    await expectSameOutcome(seed, (l) => l.submitTask(undefined, input), (s) => saveTask(s, input));
  });

  it('cria processo para uma pessoa da equipe', async () => {
    const admin = seed.teamUsers![0]!;
    const input = { ...base(), owner: admin.name, ownerId: admin.id };
    await expectSameOutcome(seed, (l) => l.submitTask(undefined, input), (s) => saveTask(s, input));
  });

  it('edita processo existente', async () => {
    const t = seed.tasks[0]!;
    const input = { ...base(), title: '  Validar contatos (revisado) ', status: 'Em andamento' };
    await expectSameOutcome(seed, (l) => l.submitTask(t.id, input), (s) => saveTask(s, input, t.id));
  });

  it('recusa processo sem título', async () => {
    const input = { ...base(), title: '  ' };
    await expectSameOutcome(seed, (l) => l.submitTask(undefined, input), (s) => saveTask(s, input));
  });

  it('mudança de etapa gera histórico', async () => {
    const t = seed.tasks[1]!;
    const { mine } = await expectSameOutcome(seed, (l) => l.changeTaskStatus(t.id, 'Concluído'), (s) => changeTaskStatus(s, t.id, 'Concluído'));
    expect(mine.audit[0]!.detail).toBe(`${t.title}: ${t.status} → Concluído`);
  });
});

describe('atendimento', () => {
  it('registra dúvida', async () => {
    const input = { title: 'Como emitir declaração?', requester: 'Ana Souza', category: 'Vida acadêmica' };
    await expectSameOutcome(seed, (l) => l.submitTicket(input), (s) => createTicket(s, input));
  });

  it('recusa dúvida sem solicitante', async () => {
    const input = { title: 'Assunto', requester: ' ', category: 'Cadastro' };
    await expectSameOutcome(seed, (l) => l.submitTicket(input), (s) => createTicket(s, input));
  });

  it('só conclui com resposta registrada', async () => {
    const t = seed.tickets[0]!;
    const without = { status: 'Resolvido', answer: '   ' };
    await expectSameOutcome(seed, (l) => l.submitTicketUpdate(t.id, without), (s) => updateTicket(s, t.id, without));
    const withAnswer = { status: 'Resolvido', answer: 'Atualize pelo módulo Comunidade.' };
    await expectSameOutcome(seed, (l) => l.submitTicketUpdate(t.id, withAnswer), (s) => updateTicket(s, t.id, withAnswer));
  });
});

describe('canal UPE', () => {
  it('cria e edita comunicado', async () => {
    const input = { title: 'Semana acadêmica', scope: 'Discente', body: 'Programação completa no site.' };
    await expectSameOutcome(seed, (l) => l.submitNotice(undefined, input), (s) => saveNotice(s, input));
    const n = seed.notices[0]!;
    const edit = { title: n.title, scope: 'Docente', body: 'Novo texto' };
    await expectSameOutcome(seed, (l) => l.submitNotice(n.id, edit), (s) => saveNotice(s, edit, n.id));
  });

  it('recusa comunicado sem conteúdo', async () => {
    const input = { title: 'Sem corpo', scope: 'Todos', body: ' ' };
    await expectSameOutcome(seed, (l) => l.submitNotice(undefined, input), (s) => saveNotice(s, input));
  });
});

describe('eventos do calendário', () => {
  const event = (): CalendarEventInput => ({
    title: 'Reunião de planejamento',
    date: dayOffset(2),
    owner: 'Gestão de Relacionamento',
    ownerId: '',
    time: '14:00',
    endTime: '15:00',
    location: 'Sala 3',
    personId: '',
    description: 'Pauta do semestre',
  });

  it('cadastra, edita e exclui evento', async () => {
    const input = event();
    const { mine } = await expectSameOutcome(seed, (l) => l.submitEvent(undefined, input), (s) => saveCalendarEvent(s, input));
    // Para editar e excluir nos dois apps, parte de um estado com o mesmo id.
    const withEvent = JSON.parse(JSON.stringify(mine)) as ConectaState;
    withEvent.calendarEvents![0]!.id = 'ev1';
    const edit = { ...input, title: 'Reunião remarcada', date: dayOffset(4), time: '', endTime: '' };
    await expectSameOutcome(withEvent, (l) => l.submitEvent('ev1', edit), (s) => saveCalendarEvent(s, edit, 'ev1'));
    await expectSameOutcome(withEvent, (l) => l.deleteEvent('ev1'), (s) => deleteCalendarEvent(s, 'ev1'));
  });

  for (const [label, patch] of [
    ['sem responsável', { owner: ' ' }],
    ['término sem início', { time: '' }],
    ['término antes do início', { endTime: '13:00' }],
    ['término igual ao início', { endTime: '14:00' }],
  ] as const) {
    it(`recusa evento ${label}`, async () => {
      const input = { ...event(), ...patch };
      await expectSameOutcome(seed, (l) => l.submitEvent(undefined, input), (s) => saveCalendarEvent(s, input));
    });
  }
});
