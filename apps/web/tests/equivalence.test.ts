/**
 * As regras em src/domain precisam produzir exatamente o mesmo resultado que o app atual.
 * Cada teste roda a função original (carregada de dist/) e a portada sobre os mesmos dados.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Campaign, ConectaState } from '@/data/schema';
import { conectaStateSchema } from '@/data/schema';
import { calendarCategories, calendarItems, monthBounds } from '@/domain/calendar';
import { dayOffset, normalize, today } from '@/domain/dates';
import { toCsv, toIcs } from '@/domain/export';
import { campaignRecipients, overdueTasks } from '@/domain/people';
import { communitySignals } from '@/domain/signals';
import { edgeState, legacySeed } from './fixtures';
import { loadLegacy, type Legacy } from './legacy';

const ids = (list: Array<{ id: string }>) => list.map((item) => item.id);
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

describe.each([
  ['dados de exemplo', legacySeed],
  ['casos de borda', edgeState],
])('equivalência com o app atual: %s', (_name, build) => {
  let state: ConectaState;
  let legacy: Legacy;

  beforeAll(async () => {
    state = await build();
    legacy = loadLegacy(state);
  });
  afterAll(() => legacy.close());

  it('o app atual abre os dados sem recriá-los', () => {
    expect(ids(legacy.state.people)).toEqual(ids(state.people));
  });

  it('validar os dados não acrescenta nem remove campos', () => {
    const parsed = conectaStateSchema.parse(state);
    expect(plain(parsed)).toEqual(plain(state));
  });

  it('destinatários de campanha', () => {
    const extra: Campaign[] = [
      { id: 'x1', title: 'x', scope: 'Todos', stage: 'Todas', course: 'Todos', period: '', status: 'Rascunho', channel: 'WhatsApp' },
      { id: 'x2', title: 'x', scope: 'Docente', stage: 'Vínculo ativo', course: 'Todos', period: '', status: 'Rascunho', channel: 'E-mail' },
      { id: 'x3', title: 'x', scope: 'Todos', stage: 'Todas', course: 'Todos', period: '', status: 'Rascunho', channel: 'E-mail', recipientIds: ['p2', 'e2', 'e3'] },
    ];
    for (const campaign of [...state.campaigns, ...extra]) {
      expect(ids(campaignRecipients(state.people, campaign)), campaign.id).toEqual(ids(legacy.recipients(campaign)));
    }
  });

  it('processos com prazo vencido', () => {
    expect(ids(overdueTasks(state.tasks, today()))).toEqual(ids(legacy.overdue()));
  });

  it('sinais de cuidado', () => {
    expect(plain(communitySignals(state, today()))).toEqual(plain(legacy.communitySignals()));
  });

  it('atividades do calendário em vários intervalos e filtros', () => {
    const year = Number(today().slice(0, 4));
    const ranges: Array<[string, string]> = [
      [dayOffset(-40), dayOffset(40)],
      [`${year}-02-01`, `${year}-03-31`],
      [`${year - 1}-12-01`, `${year + 1}-01-31`],
      [`${year + 4 - (year % 4)}-02-01`, `${year + 4 - (year % 4)}-02-29`],
    ];
    for (const type of ['Todos', ...calendarCategories] as const) {
      for (const completed of [false, true]) {
        legacy.setCalendarFilters(type, completed);
        for (const [start, end] of ranges) {
          expect(plain(calendarItems(state, start, end, { type, completed })), `${type} ${completed} ${start}`).toEqual(
            plain(legacy.calendarItems(start, end)),
          );
        }
      }
    }
    legacy.setCalendarFilters('Todos', false);
  });

  it('arquivo .ics do mês', () => {
    const stripStamp = (ics: string) => ics.replace(/DTSTAMP:\d{8}T\d{6}Z/g, 'DTSTAMP:X');
    for (const month of [today().slice(0, 7), dayOffset(32).slice(0, 7)]) {
      const { start, end } = monthBounds(month);
      const expected = legacy.exportIcs(month);
      const items = calendarItems(state, start, end);
      // O app atual não gera arquivo quando o mês está vazio.
      if (!items.length) expect(expected).toBe('');
      else expect(stripStamp(toIcs(items))).toBe(stripStamp(expected));
    }
  });
});

describe('utilitários', () => {
  let legacy: Legacy;
  beforeAll(() => {
    legacy = loadLegacy();
  });
  afterAll(() => legacy.close());

  it('CSV protege fórmulas e aspas como o app atual', () => {
    const rows = [
      ['Nome', 'Obs'],
      ['=SOMA(A1)', ' +55 81'],
      ['-1', '@user'],
      ['Aspas "duplas"', null],
      [undefined, 'ponto;e vírgula\nquebra'],
    ];
    expect(toCsv(rows)).toBe(legacy.csv(rows));
  });

  it('normalização para busca', () => {
    for (const value of ['Ção ÁÉÍ', '', null, 'Ñúñez', 42]) expect(normalize(value)).toBe(legacy.normalize(value));
  });
});
