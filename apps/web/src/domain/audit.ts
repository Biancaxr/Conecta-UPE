import type { ConectaState, TeamUser } from '@/data/schema';

/** Contexto de uma alteração: quando aconteceu e como gerar identificadores. */
export interface ChangeContext {
  now?: Date;
  newId?: () => string;
}

export const resolveContext = (ctx: ChangeContext = {}) => ({
  now: ctx.now ?? new Date(),
  newId: ctx.newId ?? (() => crypto.randomUUID()),
});

/** Perfil local em uso (mesma regra de `currentProfile` em dist/profiles.js). */
export function currentTeamUser(state: ConectaState): TeamUser | undefined {
  return state.teamUsers?.find((u) => u.id === state.currentTeamUserId);
}

/** O perfil local em uso é administrador ativo (`profileAdmin`). */
export function isLocalAdmin(state: ConectaState): boolean {
  const user = currentTeamUser(state);
  return user?.role === 'Administrador' && user.status === 'Ativo';
}

/** Registra no histórico, no topo da lista, com o nome do perfil atual como autor. */
export function appendAudit(state: ConectaState, action: string, detail: string, entity = '', ctx: ChangeContext = {}) {
  const { now, newId } = resolveContext(ctx);
  state.audit.unshift({
    id: newId(),
    at: now.toISOString(),
    action,
    detail,
    author: currentTeamUser(state)?.name || 'Equipe institucional',
    entity,
  });
}

/** Erro de regra de negócio, com a mensagem mostrada ao usuário. */
export class RuleError extends Error {}
