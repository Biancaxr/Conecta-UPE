import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, ApiError } from '@/lib/api';

/** Usuário retornado por /v1/auth/me e /v1/auth/login. */
export interface SessionUser {
  id: string;
  name: string;
  email: string;
  department?: string | null;
  position?: string | null;
  phone?: string | null;
  role: 'admin' | 'manager' | 'viewer' | string;
  /** Senha temporária: a pessoa precisa criar uma nova antes de usar o sistema. */
  mustChangePassword?: boolean;
}

/**
 * Mesmos estados de dist/auth.js:
 * - authenticated: sessão válida na API;
 * - anonymous: API respondeu 401, mostrar login;
 * - demo: não há API (404), usar os dados locais como antes.
 * Erros de rede ou 5xx viram erro da query ("Ambiente indisponível").
 */
export type Session =
  | { mode: 'authenticated'; user: SessionUser }
  | { mode: 'anonymous' }
  | { mode: 'demo' };

export const roleLabels: Record<string, string> = {
  admin: 'Administrador',
  manager: 'Responsável',
  viewer: 'Consulta',
};

export const sessionQuery = queryOptions({
  queryKey: ['session'],
  queryFn: async (): Promise<Session> => {
    const response = await apiFetch('/v1/auth/me');
    if (response.ok) {
      const body = (await response.json()) as { user: SessionUser };
      return { mode: 'authenticated', user: body.user };
    }
    if (response.status === 401) return { mode: 'anonymous' };
    if (response.status === 404) return { mode: 'demo' };
    throw new ApiError(response.status);
  },
  retry: false,
  staleTime: 5 * 60 * 1000,
  refetchOnWindowFocus: true,
});

export function useSession() {
  return useQuery(sessionQuery);
}

export class LoginError extends Error {}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (credentials: { email: string; password: string }) => {
      let response: Response;
      try {
        response = await apiFetch('/v1/auth/login', { method: 'POST', body: JSON.stringify(credentials) });
      } catch {
        throw new LoginError('Não foi possível acessar a API.');
      }
      if (response.ok) return ((await response.json()) as { user: SessionUser }).user;
      if (response.status === 429) throw new LoginError('Muitas tentativas. Aguarde 15 minutos e tente novamente.');
      if (response.status === 400 || response.status === 401) throw new LoginError('E-mail ou senha inválidos.');
      throw new LoginError('Não foi possível entrar agora. Tente novamente em instantes.');
    },
    onSuccess: (user) => {
      const next: Session = { mode: 'authenticated', user };
      queryClient.setQueryData(sessionQuery.queryKey, next);
    },
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await apiFetch('/v1/auth/logout', { method: 'POST' }).catch(() => undefined);
    },
    onSettled: () => {
      const next: Session = { mode: 'anonymous' };
      queryClient.setQueryData(sessionQuery.queryKey, next);
      // Descarta os dados do usuário anterior. A sessão fica: clear() desligaria a tela da consulta.
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'session' });
    },
  });
}
