import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Person } from '@/data/schema';
import { personStages } from '@/data/schema';
import { useDataSource } from '@/data/source';
import { useConectaState } from '@/data/useConectaState';
import { updateState } from '@/data/storage';
import { savePerson, type PersonInput } from '@/domain/community';
import { filterPeople } from '@/domain/people';
import { apiJson } from '@/lib/api';

/**
 * Comunidade com duas origens e o mesmo contrato para a tela:
 * - API (sessão ativa): busca, filtros, ordenação e paginação no servidor;
 * - navegador (modo demonstração): as mesmas operações sobre os dados do app atual.
 */

export interface PeopleQuery {
  q: string;
  type: string;
  stage: string;
  sort?: 'name' | 'type' | 'course' | 'stage' | 'contact';
  dir?: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface PeoplePage {
  items: Person[];
  total: number;
}

type ListResult =
  | { status: 'ok'; data: PeoplePage; fetching: boolean }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'empty' | 'invalid' | 'unavailable'; reason?: string };

const sortValue: Record<NonNullable<PeopleQuery['sort']>, (p: Person) => string | number> = {
  name: (p) => p.name,
  type: (p) => p.type,
  course: (p) => p.course ?? '',
  stage: (p) => personStages.indexOf(p.stage as (typeof personStages)[number]),
  contact: (p) => (p.personal ? 1 : 0),
};

/** Mesma lógica da API aplicada à lista local. */
export function queryLocalPeople(people: Person[], query: PeopleQuery): PeoplePage {
  let list = filterPeople(people, { type: query.type, stage: query.stage, query: query.q });
  if (query.sort) {
    const value = sortValue[query.sort];
    const sign = query.dir === 'desc' ? -1 : 1;
    list = [...list].sort((a, b) => {
      const x = value(a);
      const y = value(b);
      return sign * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'pt-BR'));
    });
  }
  const start = (query.page - 1) * query.pageSize;
  return { items: list.slice(start, start + query.pageSize), total: list.length };
}

const toParams = (q: PeopleQuery) =>
  new URLSearchParams(
    Object.entries(q)
      .filter(([, v]) => v !== undefined && v !== '')
      .map(([k, v]) => [k, String(v)]),
  ).toString();

export function usePeopleList(query: PeopleQuery): ListResult {
  const source = useDataSource();
  const local = useConectaState();
  const remote = useQuery({
    queryKey: ['people', query],
    queryFn: () => apiJson<PeoplePage>(`/v1/people?${toParams(query)}`),
    enabled: source === 'api',
    placeholderData: keepPreviousData,
  });

  if (source === 'api') {
    if (remote.data) return { status: 'ok', data: remote.data, fetching: remote.isFetching };
    if (remote.error) return { status: 'error', message: remote.error.message };
    return { status: 'loading' };
  }
  if (local.status !== 'ok') return { status: local.status, reason: 'reason' in local ? local.reason : undefined };
  return { status: 'ok', data: queryLocalPeople(local.state.people, query), fetching: false };
}

/** Uma pessoa com o histórico. */
export function usePerson(id: string | null): { person?: Person; loading: boolean } {
  const source = useDataSource();
  const local = useConectaState();
  const remote = useQuery({
    queryKey: ['person', id],
    queryFn: () => apiJson<Person>(`/v1/people/${encodeURIComponent(id!)}`),
    enabled: source === 'api' && !!id,
    retry: false,
  });
  if (!id) return { loading: false };
  if (source === 'api') return { person: remote.data, loading: remote.isPending };
  return { person: local.status === 'ok' ? local.state.people.find((p) => p.id === id) : undefined, loading: false };
}

/** Todas as pessoas do filtro atual, para exportar. */
export function useFetchAllPeople() {
  const source = useDataSource();
  const local = useConectaState();
  return async (query: PeopleQuery): Promise<Person[]> => {
    const all = { ...query, page: 1, pageSize: 5000 };
    if (source === 'api') return (await apiJson<PeoplePage>(`/v1/people?${toParams(all)}`)).items;
    return local.status === 'ok' ? queryLocalPeople(local.state.people, all).items : [];
  };
}

export function useSavePerson() {
  const source = useDataSource();
  const queryClient = useQueryClient();
  return useMutation<Person, Error, { input: PersonInput; id?: string }>({
    mutationFn: async ({ input, id }) => {
      if (source === 'api') {
        return apiJson<Person>(id ? `/v1/people/${encodeURIComponent(id)}` : '/v1/people', { method: id ? 'PUT' : 'POST', body: input });
      }
      let saved!: Person;
      updateState((state) => {
        saved = savePerson(state, input, id);
      });
      return saved;
    },
    onSuccess: (person) => {
      queryClient.setQueryData(['person', person.id], person);
      void queryClient.invalidateQueries({ queryKey: ['people'] });
      void queryClient.invalidateQueries({ queryKey: ['institution'] });
      void queryClient.invalidateQueries({ queryKey: ['institution-context'] });
      void queryClient.invalidateQueries({ queryKey: ['person-workspace',person.id] });
    },
  });
}

/** Arquivar existe só com a API (o app atual não tem essa operação). */
export function useArchivePerson() {
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: (id) => apiJson<void>(`/v1/people/${encodeURIComponent(id)}/archive`, { method: 'POST' }),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: ['person', id] });
      void queryClient.invalidateQueries({ queryKey: ['people'] });
      void queryClient.invalidateQueries({ queryKey: ['institution'] });
    },
  });
}

export interface ImportReport {
  dryRun: boolean;
  total: number;
  valid: number;
  created: number;
  rejected: Array<{ line: number; name: string; error: string }>;
}

export function useImportPeople() {
  const queryClient = useQueryClient();
  return useMutation<ImportReport, Error, { csv: string; dryRun: boolean }>({
    mutationFn: (body) => apiJson<ImportReport>('/v1/people/import', { method: 'POST', body }),
    onSuccess: (report) => {
      if (!report.dryRun) {void queryClient.invalidateQueries({ queryKey: ['people'] });void queryClient.invalidateQueries({queryKey:['institution']});void queryClient.invalidateQueries({queryKey:['institution-context']});}
    },
  });
}
