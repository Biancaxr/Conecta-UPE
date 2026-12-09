import { expect } from 'vitest';
import type { ConectaState } from '@/data/schema';
import { RuleError } from '@/domain/audit';
import { loadLegacy, type Legacy } from './legacy';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isoDateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/** Troca ids gerados e horários por marcadores, para comparar os dois apps. */
export function normalized(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value), (_key, v) => (typeof v === 'string' ? (uuid.test(v) ? 'UUID' : isoDateTime.test(v) ? 'HORA' : v) : v));
}

/**
 * Executa a mesma alteração no app atual (formulário real) e na regra portada e compara o
 * estado final ou a mensagem de erro. Devolve os dois estados para verificações extras.
 */
export async function expectSameOutcome(start: ConectaState, legacyAction: (legacy: Legacy) => string, newAction: (state: ConectaState) => unknown) {
  const legacy = loadLegacy(JSON.parse(JSON.stringify(start)));
  try {
    const before = JSON.parse(JSON.stringify(legacy.state)) as ConectaState;
    const legacyMessage = legacyAction(legacy);
    const legacyAfter = JSON.parse(JSON.stringify(legacy.state)) as ConectaState;

    const mine = JSON.parse(JSON.stringify(before)) as ConectaState;
    let newMessage = '';
    try {
      newAction(mine);
    } catch (error) {
      if (!(error instanceof RuleError)) throw error;
      newMessage = error.message;
    }
    const legacyFailed = JSON.stringify(legacyAfter) === JSON.stringify(before);
    if (newMessage || legacyFailed) {
      expect(newMessage, 'mensagem de erro').toBe(legacyMessage);
      expect(legacyFailed, 'o app atual também não alterou nada').toBe(true);
      expect(normalized(mine), 'nada muda quando a regra recusa').toEqual(normalized(before));
    }
    expect(normalized(mine)).toEqual(normalized(legacyAfter));
    return { mine, legacy: legacyAfter };
  } finally {
    await legacy.close();
  }
}
