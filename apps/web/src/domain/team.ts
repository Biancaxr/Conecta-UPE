import type { ConectaState, TeamUser } from '@/data/schema';
import { teamRoles } from '@/data/schema';
import { appendAudit, currentTeamUser, isLocalAdmin, resolveContext, RuleError, type ChangeContext } from './audit';
import { normalize } from './dates';

export const teamRoleDescriptions: Record<(typeof teamRoles)[number], string> = {
  Administrador: 'Gerenciar equipe e configurações do ambiente.',
  Responsável: 'Atuar nos processos e nos eventos sob sua responsabilidade.',
  Consulta: 'Consultar informações e acompanhar atividades.',
};

export const teamStatuses = ['Ativo', 'Inativo'] as const;

export interface TeamUserInput {
  name: string;
  email: string;
  phone: string;
  department: string;
  position: string;
  role: string;
  status: string;
}

export interface TeamFilter {
  query: string;
  role: string;
  status: string;
}

/** Mesmo filtro de `teamFiltered`. */
export function filterTeam(users: TeamUser[], { query, role, status }: TeamFilter): TeamUser[] {
  const q = normalize(query);
  return users.filter(
    (u) =>
      (role === 'Todos' || u.role === role) &&
      (status === 'Todos' || u.status === status) &&
      normalize([u.name, u.email, u.department].join(' ')).includes(q),
  );
}

const trim = <T extends object>(input: T): T =>
  Object.fromEntries(Object.entries(input).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])) as T;

/** E-mail livre entre os responsáveis (sem diferenciar maiúsculas). */
function emailAvailable(state: ConectaState, email: string, id?: string) {
  return !email || !(state.teamUsers ?? []).some((u) => u.id !== id && u.email && u.email.toLowerCase() === email.toLowerCase());
}

/** Nome novo do responsável aparece nos processos e eventos atribuídos a ele (`profileUpdateReferences`). */
function updateReferences(state: ConectaState, user: TeamUser) {
  state.tasks.filter((t) => t.ownerId === user.id).forEach((t) => (t.owner = user.name));
  (state.calendarEvents ?? []).filter((e) => e.ownerId === user.id).forEach((e) => (e.owner = user.name));
}

/** Atualiza o próprio perfil (`my-profile-form`). Altera `state`. */
export function saveMyProfile(state: ConectaState, input: Omit<TeamUserInput, 'role' | 'status'>, ctx: ChangeContext = {}): TeamUser {
  const d = trim(input);
  if (!d.name || !d.department) throw new RuleError('Informe o nome e o setor do responsável.');
  const user = currentTeamUser(state);
  if (!user) throw new RuleError('Perfil indisponível. Abra o app atual para recriá-lo.');
  if (!emailAvailable(state, d.email, user.id)) throw new RuleError('Este e-mail já pertence a outro responsável.');
  Object.assign(user, { name: d.name, email: d.email, phone: d.phone, department: d.department, position: d.position });
  updateReferences(state, user);
  appendAudit(state, 'Perfil pessoal atualizado', user.name, user.id, ctx);
  return user;
}

/** Cadastra ou edita um responsável (`team-user-form`). Altera `state`. */
export function saveTeamUser(state: ConectaState, input: TeamUserInput, id?: string, ctx: ChangeContext = {}): TeamUser {
  const d = trim(input);
  if (!d.name || !d.department) throw new RuleError('Informe o nome e o setor do responsável.');
  if (!isLocalAdmin(state)) throw new RuleError('A gestão da equipe está disponível para administradores.');
  const users = (state.teamUsers ??= []);
  const old = id ? users.find((u) => u.id === id) : undefined;
  if (!d.email) throw new RuleError('Informe o e-mail do responsável.');
  if (!emailAvailable(state, d.email, old?.id)) throw new RuleError('Este e-mail já pertence a outro responsável.');
  const { now, newId } = resolveContext(ctx);
  // O administrador não pode remover a própria função nem se desativar.
  const self = !!old && old.id === state.currentTeamUserId;
  const user: TeamUser = {
    ...old,
    ...d,
    id: old?.id ?? newId(),
    role: self ? 'Administrador' : d.role,
    status: self ? 'Ativo' : d.status,
    createdAt: old?.createdAt || now.toISOString(),
  };
  if (!(teamRoles as readonly string[]).includes(user.role) || !(teamStatuses as readonly string[]).includes(user.status)) {
    throw new RuleError('Selecione um perfil e um status válidos.');
  }
  if (old) users[users.indexOf(old)] = user;
  else users.push(user);
  updateReferences(state, user);
  appendAudit(state, old ? 'Responsável atualizado' : 'Responsável cadastrado', `${user.name} · ${user.role} · ${user.status}`, user.id, ctx);
  return user;
}

/** Ativa ou desativa um responsável (`teamToggleStatus`). Altera `state`. */
export function toggleTeamUserStatus(state: ConectaState, id: string, ctx: ChangeContext = {}): TeamUser {
  if (!isLocalAdmin(state)) throw new RuleError('A gestão da equipe está disponível para administradores.');
  const users = state.teamUsers ?? [];
  const user = users.find((u) => u.id === id);
  if (!user) throw new RuleError('Responsável não encontrado.');
  if (user.id === state.currentTeamUserId) throw new RuleError('Você não pode desativar o próprio perfil.');
  if (user.status === 'Ativo' && user.role === 'Administrador' && users.filter((u) => u.role === 'Administrador' && u.status === 'Ativo').length <= 1) {
    throw new RuleError('Mantenha pelo menos um administrador ativo.');
  }
  user.status = user.status === 'Ativo' ? 'Inativo' : 'Ativo';
  appendAudit(state, user.status === 'Ativo' ? 'Responsável ativado' : 'Responsável desativado', user.name, user.id, ctx);
  return user;
}

/** Responsáveis disponíveis para novas atribuições. */
export const activeTeamUsers = (state: ConectaState) => (state.teamUsers ?? []).filter((u) => u.status === 'Ativo');
