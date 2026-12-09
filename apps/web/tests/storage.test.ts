import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEY, type ConectaState, type Person } from '@/data/schema';
import { readState, StorageWriteError, updateState } from '@/data/storage';
import { createLocalRepository } from '@/data/repositories/local/collection';
import { DuplicateIdError, NotFoundError } from '@/data/repositories/types';
import { legacySeed } from './fixtures';
import { loadLegacy } from './legacy';

class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  get length() { return this.data.size; }
  clear() { this.data.clear(); }
  getItem(key: string) { return this.data.get(key) ?? null; }
  key(index: number) { return [...this.data.keys()][index] ?? null; }
  removeItem(key: string) { this.data.delete(key); }
  setItem(key: string, value: string) { this.data.set(key, String(value)); }
}

const newPerson = (id: string): Person => ({
  id, name: 'Pessoa Nova', type: 'Discente', stage: 'Vínculo ativo', course: 'Pedagogia', period: '2',
  email: 'nova@exemplo.upe.br', personal: 'nova@example.com', phone: '', birthday: '2001-05-05', joined: '2024-03-01',
  employment: '', consent: true, notes: '', history: [],
});

let storage: MemoryStorage;
let seed: ConectaState;

beforeEach(async () => {
  storage = new MemoryStorage();
  seed = await legacySeed();
  storage.setItem(STORAGE_KEY, JSON.stringify(seed));
});

describe('readState', () => {
  it('lê os dados criados pelo app atual', () => {
    const result = readState(storage);
    expect(result.status).toBe('ok');
  });

  it('informa quando ainda não há dados', () => {
    storage.clear();
    expect(readState(storage)).toEqual({ status: 'empty' });
  });

  it('recusa outra versão de dados', () => {
    storage.setItem(STORAGE_KEY, JSON.stringify({ ...seed, schema: 2 }));
    expect(readState(storage).status).toBe('invalid');
  });

  it('recusa JSON corrompido e formato inesperado', () => {
    storage.setItem(STORAGE_KEY, '{quebrado');
    expect(readState(storage).status).toBe('invalid');
    storage.setItem(STORAGE_KEY, JSON.stringify({ ...seed, people: [{ id: 'sem-nome' }] }));
    expect(readState(storage).status).toBe('invalid');
  });

  it('informa quando o navegador bloqueia o armazenamento', () => {
    expect(readState(null).status).toBe('unavailable');
  });
});

describe('updateState', () => {
  it('preserva campos que o app novo não conhece', () => {
    const raw = JSON.parse(storage.getItem(STORAGE_KEY)!);
    raw.futureModule = { keep: true };
    raw.people[0].legacyOnlyField = 'manter';
    storage.setItem(STORAGE_KEY, JSON.stringify(raw));

    updateState((state) => {
      state.settings.team = 'Equipe alterada';
    }, storage);

    const saved = JSON.parse(storage.getItem(STORAGE_KEY)!);
    expect(saved.futureModule).toEqual({ keep: true });
    expect(saved.people[0].legacyOnlyField).toBe('manter');
    expect(saved.settings.team).toBe('Equipe alterada');
    expect(saved.schema).toBe(1);
  });

  it('não grava por cima de dados inválidos', () => {
    storage.setItem(STORAGE_KEY, '{quebrado');
    expect(() => updateState(() => {}, storage)).toThrow(StorageWriteError);
    expect(storage.getItem(STORAGE_KEY)).toBe('{quebrado');
  });

  it('não permite mudar a versão nem gerar dados inválidos', () => {
    const before = storage.getItem(STORAGE_KEY);
    expect(() => updateState((s) => ({ ...s, schema: 2 }) as unknown as ConectaState, storage)).toThrow(StorageWriteError);
    expect(() => updateState((s) => { (s.people[0] as { consent: unknown }).consent = 'sim'; }, storage)).toThrow(StorageWriteError);
    expect(storage.getItem(STORAGE_KEY)).toBe(before);
  });

  it('parte sempre da versão mais recente salva (outra aba pode ter gravado)', async () => {
    const people = createLocalRepository('people', storage);
    await people.list();
    // Simula o app atual gravando em outra aba.
    const raw = JSON.parse(storage.getItem(STORAGE_KEY)!);
    raw.people.push(newPerson('outra-aba'));
    storage.setItem(STORAGE_KEY, JSON.stringify(raw));

    await people.create(newPerson('esta-aba'));
    const saved = (await people.list()).map((p) => p.id);
    expect(saved).toContain('outra-aba');
    expect(saved).toContain('esta-aba');
  });
});

describe('repositório local', () => {
  it('cria, lê, altera e remove registros', async () => {
    const people = createLocalRepository('people', storage);
    const count = (await people.list()).length;

    await people.create(newPerson('n1'));
    expect((await people.list()).length).toBe(count + 1);
    expect((await people.get('n1'))?.name).toBe('Pessoa Nova');

    const updated = await people.update('n1', { stage: 'Egresso' });
    expect(updated.stage).toBe('Egresso');
    expect(updated.id).toBe('n1');

    await people.remove('n1');
    expect(await people.get('n1')).toBeUndefined();
  });

  it('rejeita id duplicado e id inexistente', async () => {
    const people = createLocalRepository('people', storage);
    await expect(people.create(newPerson('p0'))).rejects.toThrow(DuplicateIdError);
    await expect(people.update('nao-existe', { name: 'x' })).rejects.toThrow(NotFoundError);
    await expect(people.remove('nao-existe')).rejects.toThrow(NotFoundError);
  });

  it('registra o histórico no topo, como o app atual', async () => {
    const audit = createLocalRepository('audit', storage);
    await audit.create({ id: 'a-novo', at: new Date().toISOString(), action: 'Teste', detail: '', author: 'Equipe', entity: '' });
    expect((await audit.list())[0]?.id).toBe('a-novo');
  });

  it('cria a coleção quando o app atual ainda não a criou', async () => {
    const raw = JSON.parse(storage.getItem(STORAGE_KEY)!);
    delete raw.calendarEvents;
    storage.setItem(STORAGE_KEY, JSON.stringify(raw));
    const events = createLocalRepository('calendarEvents', storage);
    expect(await events.list()).toEqual([]);
    await events.create({ id: 'ev', title: 'Evento', date: '2026-12-10' });
    expect((await events.list()).length).toBe(1);
  });

  it('devolve lista vazia quando ainda não há dados', async () => {
    storage.clear();
    expect(await createLocalRepository('people', storage).list()).toEqual([]);
  });
});

describe('convivência com o app atual', () => {
  it('o app atual abre normalmente os dados gravados pelo app novo, sem recriá-los', async () => {
    const people = createLocalRepository('people', storage);
    const tasks = createLocalRepository('tasks', storage);
    await people.create(newPerson('criado-no-novo'));
    await people.update('p0', { stage: 'Egresso', personal: 'p0@example.com' });
    await tasks.remove('t5');

    const legacy = loadLegacy(JSON.parse(storage.getItem(STORAGE_KEY)!));
    try {
      const ids = legacy.state.people.map((p) => p.id);
      expect(ids).toContain('criado-no-novo');
      expect(legacy.state.people.find((p) => p.id === 'p0')?.stage).toBe('Egresso');
      expect(legacy.state.tasks.some((t) => t.id === 't5')).toBe(false);
      expect(legacy.communitySignals().length).toBeGreaterThan(0);
    } finally {
      await legacy.close();
    }
  });
});
