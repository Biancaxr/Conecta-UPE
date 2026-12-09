import type { z } from 'zod';
import { STORAGE_KEY, SCHEMA_VERSION, conectaStateSchema, type ConectaState } from './schema';

/**
 * Acesso ao objeto compartilhado com o app atual em localStorage['upe-conecta-v1'].
 *
 * Regras da convivência (ver docs/MIGRACAO_REACT.md):
 * - nunca alterar `schema` nem remover campos desconhecidos;
 * - nunca gravar se o conteúdo atual for inválido (o usuário perderia dados);
 * - reler o conteúdo mais recente imediatamente antes de cada gravação, porque o app atual
 *   pode estar aberto em outra aba gravando o objeto inteiro.
 */

export type ReadResult =
  | { status: 'ok'; state: ConectaState }
  /** Nada salvo ainda: o app atual cria os dados de exemplo na primeira visita. */
  | { status: 'empty' }
  /** Conteúdo existe mas não pode ser usado com segurança. Não gravar por cima. */
  | { status: 'invalid'; reason: string; issues?: z.core.$ZodIssue[] }
  | { status: 'unavailable'; reason: string };

export class StorageWriteError extends Error {}

function defaultStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function readState(storage: Storage | null = defaultStorage()): ReadResult {
  if (!storage) return { status: 'unavailable', reason: 'O navegador bloqueou o armazenamento local.' };
  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return { status: 'unavailable', reason: 'O navegador bloqueou o armazenamento local.' };
  }
  if (raw === null) return { status: 'empty' };

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { status: 'invalid', reason: 'O conteúdo salvo não é um JSON válido.' };
  }
  if (!data || typeof data !== 'object') return { status: 'invalid', reason: 'O conteúdo salvo está vazio.' };
  const version = (data as { schema?: unknown }).schema;
  if (version !== SCHEMA_VERSION) {
    return { status: 'invalid', reason: `Versão de dados ${String(version)} não suportada (esperada ${SCHEMA_VERSION}).` };
  }

  const parsed = conectaStateSchema.safeParse(data);
  if (!parsed.success) {
    return { status: 'invalid', reason: 'Os dados salvos não têm o formato esperado.', issues: parsed.error.issues };
  }
  return { status: 'ok', state: parsed.data };
}

/**
 * Aplica `update` sobre a versão mais recente do estado e grava o resultado.
 * `update` recebe uma cópia e pode alterá-la ou devolver um novo objeto.
 */
export function updateState(
  update: (state: ConectaState) => ConectaState | void,
  storage: Storage | null = defaultStorage(),
): ConectaState {
  const current = readState(storage);
  if (current.status !== 'ok') {
    const reason = 'reason' in current ? current.reason : 'Ainda não há dados salvos.';
    throw new StorageWriteError(`Não é possível gravar: ${reason}`);
  }
  const draft = structuredClone(current.state);
  const next = update(draft) ?? draft;

  const checked = conectaStateSchema.safeParse(next);
  if (!checked.success) throw new StorageWriteError('A alteração geraria dados inválidos e não foi gravada.');
  if (checked.data.schema !== SCHEMA_VERSION) throw new StorageWriteError('A versão dos dados não pode ser alterada.');

  try {
    storage!.setItem(STORAGE_KEY, JSON.stringify(checked.data));
  } catch {
    throw new StorageWriteError('Não foi possível salvar neste navegador. Exporte uma cópia dos dados.');
  }
  notifyLocal();
  return checked.data;
}

// Outras abas avisam pelo evento 'storage'; a própria aba avisa por este conjunto.
const listeners = new Set<() => void>();

function notifyLocal() {
  listeners.forEach((listener) => listener());
}

/** Chama `listener` quando o estado muda nesta aba ou em outra (inclusive no app atual). */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) listener();
  };
  globalThis.addEventListener?.('storage', onStorage);
  return () => {
    listeners.delete(listener);
    globalThis.removeEventListener?.('storage', onStorage);
  };
}
