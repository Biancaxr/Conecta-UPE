import { createLocalRepository } from './local/collection';

/**
 * Ponto único de troca entre armazenamento local e API.
 * Na Fase 2, `people` e `teamUsers` passam a usar a implementação da API.
 */
export const repositories = {
  people: createLocalRepository('people'),
  campaigns: createLocalRepository('campaigns'),
  tasks: createLocalRepository('tasks'),
  automations: createLocalRepository('automations'),
  notices: createLocalRepository('notices'),
  tickets: createLocalRepository('tickets'),
  audit: createLocalRepository('audit'),
  calendarEvents: createLocalRepository('calendarEvents'),
  teamUsers: createLocalRepository('teamUsers'),
};

export type { Repository } from './types';
