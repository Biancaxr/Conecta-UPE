import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TeamUser } from '@/data/schema';
import { useDataSource } from '@/data/source';
import { updateState } from '@/data/storage';
import { useConectaState } from '@/data/useConectaState';
import { currentTeamUser, isLocalAdmin } from '@/domain/audit';
import { saveMyProfile, saveTeamUser, toggleTeamUserStatus, type TeamUserInput } from '@/domain/team';
import { sessionQuery, useSession, type Session, type SessionUser } from '@/features/auth/session';
import { apiJson } from '@/lib/api';

/**
 * Equipe com duas origens: a tabela `users` da API (sessão ativa) ou os perfis locais do
 * app atual (modo demonstração). A tela usa os rótulos em português nos dois casos.
 */

const roleToLabel: Record<string, string> = { admin: 'Administrador', manager: 'Responsável', viewer: 'Consulta' };
const labelToRole: Record<string, string> = { Administrador: 'admin', Responsável: 'manager', Consulta: 'viewer' };
const statusToLabel: Record<string, string> = { active: 'Ativo', inactive: 'Inativo' };
const labelToStatus: Record<string, string> = { Ativo: 'active', Inativo: 'inactive' };

/** Usuário da API com os campos extras da equipe. */
export interface ApiTeamUser {
  id: string;
  name: string;
  email: string;
  department: string;
  position: string;
  phone: string;
  role: string;
  status: string;
  hasPassword: boolean;
  mustChangePassword: boolean;
  createdAt: string;
}

export type TeamMember = TeamUser & { hasPassword?: boolean; mustChangePassword?: boolean };

const fromApi = (u: ApiTeamUser): TeamMember => ({
  ...u,
  role: roleToLabel[u.role] ?? u.role,
  status: statusToLabel[u.status] ?? u.status,
});

const toApi = (input: Partial<TeamUserInput> & { temporaryPassword?: string }) => ({
  ...input,
  role: input.role ? labelToRole[input.role] : undefined,
  status: input.status ? labelToStatus[input.status] : undefined,
});

export function useCanManageTeam(): boolean {
  const session = useSession();
  const data = useConectaState();
  if (session.data?.mode === 'authenticated') return session.data.user.role === 'admin';
  return data.status === 'ok' && isLocalAdmin(data.state);
}

export function useTeam(): { ready: boolean; error?: string; users: TeamMember[]; current?: TeamMember } {
  const source = useDataSource();
  const session = useSession();
  const canManage = useCanManageTeam();
  const local = useConectaState();
  const remote = useQuery({
    queryKey: ['users'],
    queryFn: async () => (await apiJson<{ items: ApiTeamUser[] }>('/v1/users')).items.map(fromApi),
    enabled: source === 'api' && canManage,
  });

  if (source === 'api') {
    const me = session.data?.mode === 'authenticated' ? session.data.user : undefined;
    const current: TeamMember | undefined = me && {
      id: me.id,
      name: me.name,
      email: me.email,
      phone: me.phone ?? '',
      department: me.department ?? '',
      position: me.position ?? '',
      role: roleToLabel[me.role] ?? me.role,
      status: 'Ativo',
    };
    return { ready: !canManage || !!remote.data, error: remote.error?.message, users: remote.data ?? [], current };
  }
  const state = local.status === 'ok' ? local.state : undefined;
  return { ready: !!state, users: state?.teamUsers ?? [], current: state ? currentTeamUser(state) : undefined };
}

/** Atualiza o usuário da sessão em cache (nome, iniciais e troca de senha aparecem na hora). */
function useUpdateSessionUser() {
  const queryClient = useQueryClient();
  return (user: Partial<SessionUser>) =>
    queryClient.setQueryData<Session>(sessionQuery.queryKey, (old) => (old?.mode === 'authenticated' ? { ...old, user: { ...old.user, ...user } } : old));
}

export function useSaveTeamUser() {
  const source = useDataSource();
  const queryClient = useQueryClient();
  return useMutation<unknown, Error, { input: TeamUserInput & { temporaryPassword?: string }; id?: string }>({
    mutationFn: async ({ input, id }) => {
      if (source === 'api') {
        return apiJson(id ? `/v1/users/${id}` : '/v1/users', { method: id ? 'PUT' : 'POST', body: toApi(input) });
      }
      updateState((state) => {
        saveTeamUser(state, input, id);
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  });
}

export function useToggleTeamUser() {
  const source = useDataSource();
  const queryClient = useQueryClient();
  return useMutation<unknown, Error, string>({
    mutationFn: async (id) => {
      if (source === 'api') return apiJson(`/v1/users/${id}/status`, { method: 'POST' });
      updateState((state) => {
        toggleTeamUserStatus(state, id);
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  });
}

/** Senha temporária definida pelo administrador (só com a API). */
export function useSetTemporaryPassword() {
  const queryClient = useQueryClient();
  return useMutation<unknown, Error, { id: string; temporaryPassword: string }>({
    mutationFn: ({ id, temporaryPassword }) => apiJson(`/v1/users/${id}/password`, { method: 'POST', body: { temporaryPassword } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  });
}

export function useSaveMyProfile() {
  const source = useDataSource();
  const updateSession = useUpdateSessionUser();
  const queryClient = useQueryClient();
  return useMutation<unknown, Error, Omit<TeamUserInput, 'role' | 'status'>>({
    mutationFn: async (input) => {
      if (source === 'api') {
        const { user } = await apiJson<{ user: ApiTeamUser }>('/v1/auth/me', { method: 'PATCH', body: input });
        updateSession(user);
        return;
      }
      updateState((state) => {
        saveMyProfile(state, input);
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  });
}

export function useChangePassword() {
  const updateSession = useUpdateSessionUser();
  return useMutation<unknown, Error, { currentPassword: string; newPassword: string }>({
    mutationFn: async (body) => {
      await apiJson('/v1/auth/password', { method: 'POST', body });
      updateSession({ mustChangePassword: false });
    },
  });
}
