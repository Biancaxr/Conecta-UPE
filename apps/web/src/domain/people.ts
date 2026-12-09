import type { Campaign, ConectaState, Person, Task } from '@/data/schema';
import { normalize, today as todayIso } from './dates';

/** Pessoas que receberiam a campanha (mesma regra de `recipients` em dist/app.js). */
export function campaignRecipients(people: Person[], campaign: Campaign): Person[] {
  return people.filter(
    (p) =>
      (campaign.recipientIds ? campaign.recipientIds.includes(p.id) : true) &&
      (campaign.scope === 'Todos' || p.type === campaign.scope) &&
      (campaign.stage === 'Todas' || p.stage === campaign.stage) &&
      (campaign.course === 'Todos' || p.course === campaign.course) &&
      (!campaign.period || p.period === campaign.period) &&
      p.consent &&
      !!(campaign.channel === 'WhatsApp' ? p.phone : p.stage === 'Egresso' ? p.personal : p.email || p.personal),
  );
}

export interface PeopleFilter {
  type: string;
  stage: string;
  query: string;
}

/** Filtro da tela Comunidade (mesma regra de `filteredPeople`). */
export function filterPeople(people: Person[], { type, stage, query }: PeopleFilter): Person[] {
  const q = normalize(query);
  return people.filter(
    (p) =>
      (type === 'Todos' || p.type === type) &&
      (stage === 'Todas' || p.stage === stage) &&
      normalize([p.name, p.email, p.personal, p.course].join(' ')).includes(q),
  );
}

/** Processos não concluídos com prazo anterior a hoje. */
export function overdueTasks(tasks: Task[], today: string = todayIso()): Task[] {
  return tasks.filter((t) => t.status !== 'Concluído' && (t.due ?? '') < today);
}

export function overdueCount(state: Pick<ConectaState, 'tasks'>, today?: string): number {
  return overdueTasks(state.tasks, today).length;
}
