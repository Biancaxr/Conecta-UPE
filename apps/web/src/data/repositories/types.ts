/**
 * Contrato que as telas usam para ler e gravar uma coleção.
 * Hoje a implementação é `local` (localStorage compartilhado com o app atual);
 * quando a API do piloto tiver o endpoint, entra uma implementação `api` com o mesmo contrato.
 */
export interface Repository<T extends { id: string }> {
  list(): Promise<T[]>;
  get(id: string): Promise<T | undefined>;
  create(record: T): Promise<T>;
  update(id: string, changes: Partial<Omit<T, 'id'>>): Promise<T>;
  remove(id: string): Promise<void>;
}

export class NotFoundError extends Error {
  constructor(collection: string, id: string) {
    super(`Registro ${id} não encontrado em ${collection}.`);
  }
}

export class DuplicateIdError extends Error {
  constructor(collection: string, id: string) {
    super(`Já existe um registro ${id} em ${collection}.`);
  }
}
