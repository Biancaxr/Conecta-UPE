import { useConectaState } from '@/data/useConectaState';
import { initials } from '@/domain/dates';
import { roleLabels, useSession } from '@/features/auth/session';

export interface CurrentProfile {
  name: string;
  email: string;
  role: string;
  department: string;
  position: string;
  initials: string;
  /** 'api' quando vem da sessão; 'local' no modo demonstração (perfil salvo no navegador). */
  source: 'api' | 'local';
}

/** Quem está usando o app: usuário da API ou, no modo demonstração, o perfil local do app atual. */
export function useCurrentProfile(): CurrentProfile {
  const session = useSession();
  const data = useConectaState();

  if (session.data?.mode === 'authenticated') {
    const user = session.data.user;
    return {
      name: user.name,
      email: user.email,
      role: roleLabels[user.role] ?? user.role,
      department: user.department ?? '',
      position: user.position ?? '',
      initials: initials(user.name).toUpperCase(),
      source: 'api',
    };
  }

  const state = data.status === 'ok' ? data.state : undefined;
  const local = state?.teamUsers?.find((u) => u.id === state.currentTeamUserId) ?? state?.teamUsers?.[0];
  const name = local?.name || state?.settings.team || 'Gestão de Relacionamento';
  return {
    name,
    email: local?.email ?? '',
    role: local?.role ?? 'Administrador',
    department: local?.department ?? '',
    position: local?.position ?? '',
    initials: initials(name).toUpperCase(),
    source: 'local',
  };
}
