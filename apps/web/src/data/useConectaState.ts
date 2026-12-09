import { useSyncExternalStore } from 'react';
import { STORAGE_KEY } from './schema';
import { readState, subscribe, type ReadResult } from './storage';

// useSyncExternalStore exige o mesmo objeto enquanto o conteúdo não muda.
let cachedRaw: string | null | undefined;
let cachedResult: ReadResult = { status: 'empty' };

function snapshot(): ReadResult {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return readState(null);
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedResult = readState();
  }
  return cachedResult;
}

/** Estado compartilhado com o app atual, atualizado quando qualquer aba grava. */
export function useConectaState(): ReadResult {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
