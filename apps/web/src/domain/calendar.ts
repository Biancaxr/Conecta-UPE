import type { ConectaState } from '@/data/schema';
import { toIsoDate } from './dates';
import { campaignRecipients } from './people';

export const calendarCategories = ['Processos', 'Campanhas', 'Aniversários', 'Tempo de vínculo', 'Eventos'] as const;
export type CalendarCategory = (typeof calendarCategories)[number];

export interface CalendarItem {
  key: string;
  id: string;
  title: string;
  date: string;
  time: string;
  endTime?: string;
  category: CalendarCategory;
  action: 'task-edit' | 'campaign-preview' | 'person' | 'calendar-detail';
  detail: string;
  completed?: boolean;
  location?: string;
  description?: string;
  [extra: string]: unknown;
}

export interface CalendarFilter {
  /** Categoria ou 'Todos'. */
  type?: CalendarCategory | 'Todos';
  /** Incluir processos concluídos. */
  completed?: boolean;
}

/**
 * Atividades entre `start` e `end` (inclusive), lidas diretamente dos registros.
 * Mesma regra de `calendarItems` em dist/calendar.js.
 */
export function calendarItems(
  state: ConectaState,
  start: string,
  end: string,
  { type = 'Todos', completed = false }: CalendarFilter = {},
): CalendarItem[] {
  const items: CalendarItem[] = [];

  state.tasks
    .filter((t) => t.due && (completed || t.status !== 'Concluído'))
    .forEach((t) =>
      items.push({
        key: 'task:' + t.id,
        id: t.id,
        title: t.title,
        date: t.due!,
        time: '',
        category: 'Processos',
        action: 'task-edit',
        detail: `${t.owner} · ${t.status}`,
        completed: t.status === 'Concluído',
      }),
    );

  state.campaigns
    .filter((c) => c.date && c.status === 'Programada')
    .forEach((c) =>
      items.push({
        key: 'campaign:' + c.id,
        id: c.id,
        title: c.title,
        date: c.date!,
        time: typeof c.scheduledAt === 'string' ? new Date(c.scheduledAt).toLocaleTimeString('pt-BR', {timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'}) : '',
        category: 'Campanhas',
        action: 'campaign-preview',
        detail: `${c.channel} · ${typeof c.recipientCount === 'number' ? c.recipientCount : campaignRecipients(state.people, c).length} destinatário(s)`,
      }),
    );

  for (let y = Number(start.slice(0, 4)); y <= Number(end.slice(0, 4)); y++) {
    for (const p of state.people) {
      for (const kind of ['birthday', 'joined'] as const) {
        const d = p[kind];
        if (!d || d.length !== 10) continue;
        if (kind === 'joined' && (p.stage !== 'Vínculo ativo' || y <= Number(d.slice(0, 4)))) continue;
        if (kind === 'birthday' && y < Number(d.slice(0, 4))) continue;
        const annual = `${y}-${d.slice(5)}`;
        const parsed = new Date(annual + 'T12:00:00');
        // Descarta 29/02 em anos não bissextos.
        if (Number.isNaN(parsed.getTime()) || toIsoDate(parsed) !== annual) continue;
        items.push({
          key: `${kind}:${p.id}:${y}`,
          id: p.id,
          title: kind === 'birthday' ? `Aniversário · ${p.name}` : `${y - Number(d.slice(0, 4))} ano(s) de vínculo · ${p.name}`,
          date: annual,
          time: '',
          category: kind === 'birthday' ? 'Aniversários' : 'Tempo de vínculo',
          action: 'person',
          detail: `${p.type} · ${p.course}`,
        });
      }
    }
  }

  (state.calendarEvents ?? []).forEach((e) =>
    items.push({
      ...e,
      time: e.time ?? '',
      key: 'event:' + e.id,
      category: 'Eventos',
      action: 'calendar-detail',
      detail: [e.time || 'Dia inteiro', e.owner, e.location].filter(Boolean).join(' · '),
    }),
  );

  return items
    .filter((e) => e.date >= start && e.date <= end && (type === 'Todos' || e.category === type))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '') || a.title.localeCompare(b.title, 'pt-BR'),
    );
}

/** Primeiro e último dia do mês AAAA-MM. */
export function monthBounds(month: string): { start: string; end: string } {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return { start: `${month}-01`, end: toIsoDate(new Date(y, m, 0, 12)) };
}
