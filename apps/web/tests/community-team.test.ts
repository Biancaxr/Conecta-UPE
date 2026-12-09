/**
 * Regras de Comunidade e Equipe: o app novo precisa produzir o mesmo resultado que o app atual.
 * Do lado do app atual, os testes preenchem e enviam os formulários reais (dist/app.js e dist/profiles.js).
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { ConectaState } from '@/data/schema';
import { RuleError } from '@/domain/audit';
import { emptyPersonInput, personToInput, savePerson, type PersonInput } from '@/domain/community';
import { saveMyProfile, saveTeamUser, toggleTeamUserStatus, type TeamUserInput } from '@/domain/team';
import { legacySeed } from './fixtures';
import { loadLegacy, type Legacy } from './legacy';

let seed: ConectaState;
let open: Legacy[] = [];
beforeAll(async () => {
  seed = await legacySeed();
});
afterEach(async () => {
  await Promise.all(open.map((l) => l.close()));
  open = [];
});

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** Remove o que varia entre execuções (ids novos e horários) para comparar os dois resultados. */
function comparable(state: ConectaState, before: ConectaState) {
  const known = new Set<string>([
    ...before.people.map((p) => p.id),
    ...(before.teamUsers ?? []).map((u) => u.id),
    ...before.tasks.map((t) => t.id),
  ]);
  const id = (v: string) => (known.has(v) ? v : 'NOVO');
  const s = clone(state);
  return {
    people: s.people.map((p) => ({ ...p, id: id(p.id), history: p.history?.map((h) => h.text) })),
    teamUsers: (s.teamUsers ?? []).map((u) => ({ ...u, id: id(u.id), createdAt: known.has(u.id) ? u.createdAt : 'X' })),
    tasks: s.tasks.map((t) => ({ ...t, ownerId: t.ownerId && id(t.ownerId) })),
    calendarEvents: (s.calendarEvents ?? []).map((e) => ({ ...e, ownerId: e.ownerId && id(e.ownerId as string) })),
    audit: s.audit.map(({ action, detail, author, entity }) => ({ action, detail, author, entity: entity && id(entity) })),
    currentTeamUserId: s.currentTeamUserId,
  };
}

/** Executa a mesma alteração nos dois apps e compara o estado final ou a mensagem de erro. */
function expectSameOutcome(
  start: ConectaState,
  legacyAction: (legacy: Legacy) => string,
  newAction: (state: ConectaState) => unknown,
) {
  const legacy = loadLegacy(clone(start));
  open.push(legacy);
  const before = clone(legacy.state);
  const legacyMessage = legacyAction(legacy);
  const legacyAfter = clone(legacy.state);

  const mine = clone(before);
  let newMessage = '';
  try {
    newAction(mine);
  } catch (error) {
    if (!(error instanceof RuleError)) throw error;
    newMessage = error.message;
    // Em caso de erro, nada muda.
    expect(comparable(mine, before)).toEqual(comparable(before, before));
  }
  const legacyFailed = JSON.stringify(legacyAfter) === JSON.stringify(before);
  if (newMessage || legacyFailed) {
    expect(newMessage, 'mensagem de erro').toBe(legacyMessage);
    expect(legacyFailed, 'o app atual também não alterou nada').toBe(true);
  }
  expect(comparable(mine, before)).toEqual(comparable(legacyAfter, before));
}

const asFormValues = (input: PersonInput) => ({ ...input });

describe('cadastro de pessoas', () => {
  const valid: PersonInput = {
    ...emptyPersonInput(),
    name: '  Pessoa de Teste ',
    email: 'teste@exemplo.com',
    personal: 'teste.pessoal@example.com',
    birthday: '1999-03-14',
    period: '2',
    phone: '(81) 99999-0000',
    notes: 'Observação',
  };

  it('cria uma pessoa com histórico e auditoria', () => {
    expectSameOutcome(seed, (l) => l.submitPerson(undefined, asFormValues(valid)), (s) => savePerson(s, valid));
  });

  it('muda a etapa e registra a mudança da jornada', () => {
    const p0 = seed.people[0]!;
    const input = { ...personToInput(p0), stage: 'Egresso', personal: p0.personal || 'novo@example.com', employment: 'Empregado' };
    expectSameOutcome(seed, (l) => l.submitPerson(p0.id, asFormValues(input)), (s) => savePerson(s, input, p0.id));
  });

  it('edita sem mudar a etapa', () => {
    const p = seed.people[3]!;
    const input = { ...personToInput(p), phone: '(81) 3333-4444', consent: false };
    expectSameOutcome(seed, (l) => l.submitPerson(p.id, asFormValues(input)), (s) => savePerson(s, input, p.id));
  });

  const existing = () => seed.people[0]!;
  for (const [label, build] of [
    ['sem nome', () => ({ ...valid, name: '   ' })],
    ['sem nenhum e-mail', () => ({ ...valid, email: '', personal: '' })],
    ['e-mail institucional repetido (maiúsculas)', () => ({ ...valid, email: existing().email!.toUpperCase() })],
    ['e-mail pessoal repetido', () => ({ ...valid, personal: existing().personal! })],
    ['egresso sem e-mail pessoal', () => ({ ...valid, stage: 'Egresso', personal: '' })],
  ] as const) {
    it(`recusa: ${label}`, () => {
      const input = build();
      expectSameOutcome(seed, (l) => l.submitPerson(undefined, asFormValues(input)), (s) => savePerson(s, input));
    });
  }

  it('a própria pessoa pode manter o e-mail ao editar', () => {
    const p = existing();
    const input = personToInput(p);
    expectSameOutcome(seed, (l) => l.submitPerson(p.id, asFormValues(input)), (s) => savePerson(s, input, p.id));
  });
});

describe('equipe e perfil', () => {
  const maria: TeamUserInput = {
    name: 'Maria Oliveira',
    email: 'maria@example.com',
    phone: '',
    department: 'Escolaridade',
    position: 'Analista acadêmica',
    role: 'Responsável',
    status: 'Ativo',
  };

  /** Estado com Maria cadastrada e responsável por um processo e um evento. */
  function withMaria() {
    const s = clone(seed);
    const user = saveTeamUser(s, maria, undefined, { newId: () => 'maria' });
    s.tasks.push({ id: 'tm', title: 'Acompanhamento de matrícula', owner: user.name, ownerId: user.id, priority: 'Média', status: 'A fazer', due: '', personId: '', description: '' });
    s.calendarEvents = [{ id: 'em', title: 'Atendimento', date: '2026-12-10', owner: user.name, ownerId: user.id } as never];
    return s;
  }

  it('cadastra responsável', () => {
    expectSameOutcome(seed, (l) => l.submitTeamUser(undefined, maria), (s) => saveTeamUser(s, maria));
  });

  for (const [label, input] of [
    ['e-mail repetido em maiúsculas', { ...maria, email: 'MARIA@example.com', name: 'Duplicado' }],
    ['sem e-mail', { ...maria, email: '' }],
    ['sem setor', { ...maria, department: ' ' }],
    ['sem nome', { ...maria, name: '' }],
  ] as const) {
    it(`recusa responsável: ${label}`, () => {
      const start = withMaria();
      expectSameOutcome(start, (l) => l.submitTeamUser(undefined, input), (s) => saveTeamUser(s, input));
    });
  }

  it('renomear atualiza processos e eventos atribuídos', () => {
    const start = withMaria();
    const input = { ...maria, name: 'Maria Costa' };
    expectSameOutcome(start, (l) => l.submitTeamUser('maria', input), (s) => saveTeamUser(s, input, 'maria'));
  });

  it('o administrador não perde a própria função ao editar', () => {
    const self = seed.teamUsers!.find((u) => u.id === seed.currentTeamUserId)!;
    const input = { ...maria, name: self.name, email: 'admin@example.com', department: 'RH', role: 'Consulta', status: 'Inativo' };
    expectSameOutcome(seed, (l) => l.submitTeamUser(self.id, input), (s) => saveTeamUser(s, input, self.id));
  });

  it('desativa e reativa responsável', () => {
    const start = withMaria();
    expectSameOutcome(start, (l) => l.toggleTeamUser('maria'), (s) => toggleTeamUserStatus(s, 'maria'));
    const inactive = clone(start);
    toggleTeamUserStatus(inactive, 'maria');
    expectSameOutcome(inactive, (l) => l.toggleTeamUser('maria'), (s) => toggleTeamUserStatus(s, 'maria'));
  });

  it('não permite desativar o próprio perfil', () => {
    expectSameOutcome(seed, (l) => l.toggleTeamUser(seed.currentTeamUserId!), (s) => toggleTeamUserStatus(s, seed.currentTeamUserId!));
  });

  it('quem não é administrador não altera a equipe', () => {
    const start = withMaria();
    start.teamUsers!.find((u) => u.id === start.currentTeamUserId)!.role = 'Consulta';
    expectSameOutcome(start, (l) => l.toggleTeamUser('maria'), (s) => toggleTeamUserStatus(s, 'maria'));
  });

  it('edita o próprio perfil e passa a assinar o histórico', () => {
    const input = { name: 'Ana Martins', email: 'ana.admin@example.com', phone: '', department: 'Gestão de Pessoas', position: 'Coordenação' };
    expectSameOutcome(seed, (l) => l.submitMyProfile(input), (s) => saveMyProfile(s, input));
    const s = clone(seed);
    saveMyProfile(s, input);
    savePerson(s, { ...emptyPersonInput(), name: 'Outra', email: 'outra@example.com' });
    expect(s.audit[0]!.author).toBe('Ana Martins');
  });

  it('recusa e-mail de outro responsável no próprio perfil', () => {
    const start = withMaria();
    const input = { name: 'Ana', email: 'Maria@Example.com', phone: '', department: 'RH', position: '' };
    expectSameOutcome(start, (l) => l.submitMyProfile(input), (s) => saveMyProfile(s, input));
  });
});
