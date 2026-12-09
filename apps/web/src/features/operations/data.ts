import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CalendarEvent, ConectaState, Notice, Person, Task, Ticket } from '@/data/schema';
import { useDataSource } from '@/data/source';
import { updateState } from '@/data/storage';
import { useConectaState } from '@/data/useConectaState';
import { calendarItems, type CalendarFilter, type CalendarItem } from '@/domain/calendar';
import {
  changeTaskStatus,
  createTicket,
  deleteCalendarEvent,
  saveCalendarEvent,
  saveNotice,
  saveTask,
  updateTicket,
  type CalendarEventInput,
  type NoticeInput,
  type TaskInput,
  type TicketInput,
} from '@/domain/operations';
import { useSession } from '@/features/auth/session';
import { apiJson } from '@/lib/api';
import { useCampaigns } from '@/features/campaigns/data';

/**
 * Processos, atendimentos, comunicados e calendário com duas origens (API ou navegador),
 * no mesmo formato para as telas. Ver features/people/data.ts.
 */

type Loadable<T> = { status: 'ok'; data: T } | { status: 'loading' } | { status: 'error'; message: string };

function fromQuery<T>(query: { data?: T; error: Error | null }): Loadable<T> {
  if (query.data) return { status: 'ok', data: query.data };
  if (query.error) return { status: 'error', message: query.error.message };
  return { status: 'loading' };
}

function fromLocal<T>(local: ReturnType<typeof useConectaState>, pick: (s: ConectaState) => T): Loadable<T> {
  if (local.status === 'ok') return { status: 'ok', data: pick(local.state) };
  if (local.status === 'empty') return { status: 'error', message: 'Ainda não há dados neste navegador. Abra o app atual uma vez para criar os dados de exemplo.' };
  return { status: 'error', message: 'reason' in local ? local.reason : 'Não foi possível ler os dados.' };
}

/** Executa uma regra do domínio sobre os dados locais e devolve o resultado. */
function local<T>(fn: (state: ConectaState) => T): T {
  let result!: T;
  updateState((state) => {
    result = fn(state);
  });
  return result;
}

export type TaskRow = Task & { personName?: string };

/** Mutação que escolhe a origem e invalida as consultas afetadas. */
function useDualMutation<V, R>(api: (v: V) => Promise<R>, localFn: (state: ConectaState, v: V) => R, invalidate: string[][]) {
  const source = useDataSource();
  const queryClient = useQueryClient();
  return useMutation<R, Error, V>({
    mutationFn: async (v) => (source === 'api' ? api(v) : local((s) => localFn(s, v))),
    onSuccess: () => invalidate.forEach((queryKey) => void queryClient.invalidateQueries({ queryKey })),
  });
}

// ——— Referências para os formulários ———

export interface Option {
  id: string;
  name: string;
  detail?: string;
}

/** Pessoas ativas da equipe (para responsável). */
export function useTeamOptions(): Option[] {
  const source = useDataSource();
  const state = useConectaState();
  const remote = useQuery({
    queryKey: ['users', 'options'],
    queryFn: async () => (await apiJson<{ items: Array<{ id: string; name: string; department: string }> }>('/v1/users/options')).items,
    enabled: source === 'api',
  });
  if (source === 'api') return (remote.data ?? []).map((u) => ({ id: u.id, name: u.name, detail: u.department }));
  return state.status === 'ok'
    ? (state.state.teamUsers ?? []).filter((u) => u.status === 'Ativo').map((u) => ({ id: u.id, name: u.name, detail: u.department }))
    : [];
}

/** Todas as pessoas (para vincular e para o calendário). */
export function useAllPeople(): Person[] {
  const source = useDataSource();
  const state = useConectaState();
  const remote = useQuery({
    queryKey: ['people', 'all'],
    queryFn: async () => (await apiJson<{ items: Person[] }>('/v1/people?pageSize=5000&sort=name')).items,
    enabled: source === 'api',
  });
  if (source === 'api') return remote.data ?? [];
  return state.status === 'ok' ? state.state.people : [];
}

/** Quem pode criar e editar (consulta só lê). No modo demonstração, todos editam, como no app atual. */
export function useCanEdit(): boolean {
  const session = useSession();
  return session.data?.mode !== 'authenticated' || session.data.user.role !== 'viewer';
}

// ——— Processos ———

export function useTasks(): Loadable<TaskRow[]> {
  const source = useDataSource();
  const state = useConectaState();
  const remote = useQuery({
    queryKey: ['tasks'],
    queryFn: async () => (await apiJson<{ items: TaskRow[] }>('/v1/tasks')).items,
    enabled: source === 'api',
  });
  if (source === 'api') return fromQuery(remote);
  return fromLocal(state, (s) => s.tasks.map((t) => ({ ...t, personName: s.people.find((p) => p.id === t.personId)?.name })));
}

export const useSaveTask = () =>
  useDualMutation<{ input: TaskInput; id?: string }, Task>(
    ({ input, id }) => apiJson(id ? `/v1/tasks/${id}` : '/v1/tasks', { method: id ? 'PUT' : 'POST', body: input }),
    (s, { input, id }) => saveTask(s, input, id),
    [['tasks']],
  );

export const useChangeTaskStatus = () =>
  useDualMutation<{ id: string; status: string }, Task>(
    ({ id, status }) => apiJson(`/v1/tasks/${id}/status`, { method: 'POST', body: { status } }),
    (s, { id, status }) => changeTaskStatus(s, id, status),
    [['tasks']],
  );

// ——— Atendimento ———

export function useTickets(): Loadable<Ticket[]> {
  const source = useDataSource();
  const state = useConectaState();
  const remote = useQuery({ queryKey: ['tickets'], queryFn: async () => (await apiJson<{ items: Ticket[] }>('/v1/tickets')).items, enabled: source === 'api' });
  return source === 'api' ? fromQuery(remote) : fromLocal(state, (s) => s.tickets);
}

export const useCreateTicket = () =>
  useDualMutation<TicketInput, Ticket>((input) => apiJson('/v1/tickets', { method: 'POST', body: input }), (s, input) => createTicket(s, input), [['tickets']]);

export const useUpdateTicket = () =>
  useDualMutation<{ id: string; status: string; answer: string }, Ticket>(
    ({ id, ...body }) => apiJson(`/v1/tickets/${id}`, { method: 'PUT', body }),
    (s, { id, ...input }) => updateTicket(s, id, input),
    [['tickets']],
  );

// ——— Canal UPE ———

/** Comunicado como a tela usa (com a API, inclui situação e autoria). */
export interface NoticeRow {
  id: string;
  title: string;
  scope: string;
  body?: string;
  createdAt?: string;
  status?: 'Rascunho' | 'Publicado';
  author?: string;
  publishedAt?: string;
}

export function useNotices(): Loadable<NoticeRow[]> {
  const source = useDataSource();
  const state = useConectaState();
  const remote = useQuery({ queryKey: ['notices'], queryFn: async () => (await apiJson<{ items: NoticeRow[] }>('/v1/notices')).items, enabled: source === 'api' });
  return source === 'api' ? fromQuery(remote) : fromLocal(state, (s) => s.notices.map(({ id, title, scope, body, createdAt }) => ({ id, title, scope, body, createdAt })));
}

export const useSaveNotice = () =>
  useDualMutation<{ input: NoticeInput; id?: string }, Notice>(
    ({ input, id }) => apiJson(id ? `/v1/notices/${id}` : '/v1/notices', { method: id ? 'PUT' : 'POST', body: input }),
    (s, { input, id }) => saveNotice(s, input, id),
    [['notices']],
  );

export function usePublishNotice() {
  const queryClient = useQueryClient();
  return useMutation<Notice, Error, string>({
    mutationFn: (id) => apiJson(`/v1/notices/${id}/publish`, { method: 'POST' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notices'] }),
  });
}

// ——— Calendário ———

/**
 * Atividades do período, sempre calculadas pela mesma regra (domain/calendar.ts): prazos de
 * processos, aniversários, tempo de vínculo e eventos. Com a API, as campanhas entram na Fase 4.
 */
export function useCalendar(start: string, end: string, filter: CalendarFilter): Loadable<{ items: CalendarItem[]; events: CalendarEvent[] }> {
  const source = useDataSource();
  const state = useConectaState();
  const tasks = useTasks();
  const people = useAllPeople();
  const campaigns = useCampaigns();
  const events = useQuery({
    queryKey: ['calendar-events', start, end],
    queryFn: async () => (await apiJson<{ items: CalendarEvent[] }>(`/v1/calendar-events?start=${start}&end=${end}`)).items,
    enabled: source === 'api',
  });

  if (source === 'api') {
    if (events.error) return { status: 'error', message: events.error.message };
    if (tasks.status === 'error') return tasks;
    if (campaigns.error) return { status: 'error', message: campaigns.error.message };
    if (!events.data || tasks.status !== 'ok' || !campaigns.data) return { status: 'loading' };
    const pseudo = { tasks: tasks.data, campaigns: campaigns.data, people, calendarEvents: events.data } as unknown as ConectaState;
    return { status: 'ok', data: { items: calendarItems(pseudo, start, end, filter), events: events.data } };
  }
  return fromLocal(state, (s) => ({ items: calendarItems(s, start, end, filter), events: s.calendarEvents ?? [] }));
}

export const useSaveEvent = () =>
  useDualMutation<{ input: CalendarEventInput; id?: string }, CalendarEvent>(
    ({ input, id }) => apiJson(id ? `/v1/calendar-events/${id}` : '/v1/calendar-events', { method: id ? 'PUT' : 'POST', body: input }),
    (s, { input, id }) => saveCalendarEvent(s, input, id),
    [['calendar-events']],
  );

export const useDeleteEvent = () =>
  useDualMutation<string, void>(
    (id) => apiJson(`/v1/calendar-events/${id}`, { method: 'DELETE' }),
    (s, id) => deleteCalendarEvent(s, id),
    [['calendar-events']],
  );
