import type { CollectionName, ConectaState } from '../../schema';
import { readState, updateState, StorageWriteError } from '../../storage';
import { DuplicateIdError, NotFoundError, type Repository } from '../types';

type Item<K extends CollectionName> = NonNullable<ConectaState[K]>[number];

/** Repositório de uma coleção dentro do objeto compartilhado com o app atual. */
export function createLocalRepository<K extends CollectionName>(
  collection: K,
  storage?: Storage | null,
): Repository<Item<K>> {
  const items = (state: ConectaState) => (state[collection] ?? []) as Item<K>[];
  const write = (fn: (list: Item<K>[], state: ConectaState) => void) =>
    updateState((state) => {
      if (!state[collection]) (state as Record<string, unknown>)[collection] = [];
      fn(items(state), state);
    }, storage);

  const read = () => {
    const result = readState(storage);
    if (result.status === 'ok') return items(result.state);
    if (result.status === 'empty') return [];
    throw new StorageWriteError(result.reason);
  };

  return {
    async list() {
      return read();
    },
    async get(id) {
      return read().find((item) => item.id === id);
    },
    async create(record) {
      write((list) => {
        if (list.some((item) => item.id === record.id)) throw new DuplicateIdError(collection, record.id);
        // O app atual mostra os registros mais recentes primeiro no histórico.
        if (collection === 'audit') list.unshift(record);
        else list.push(record);
      });
      return record;
    },
    async update(id, changes) {
      let updated: Item<K> | undefined;
      write((list) => {
        const index = list.findIndex((item) => item.id === id);
        if (index < 0) throw new NotFoundError(collection, id);
        updated = { ...list[index]!, ...changes, id } as Item<K>;
        list[index] = updated;
      });
      return updated!;
    },
    async remove(id) {
      write((list) => {
        const index = list.findIndex((item) => item.id === id);
        if (index < 0) throw new NotFoundError(collection, id);
        list.splice(index, 1);
      });
    },
  };
}
