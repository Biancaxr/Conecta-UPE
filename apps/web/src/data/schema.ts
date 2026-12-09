import { z } from 'zod';

/**
 * Formato do objeto salvo pelo app atual em localStorage['upe-conecta-v1'].
 *
 * Todos os objetos são "loose": campos que não conhecemos são preservados ao gravar.
 * Isso é obrigatório durante a convivência, porque o app atual recria os dados de
 * exemplo (apagando o que existe) se encontrar `schema` diferente de 1.
 */
export const STORAGE_KEY = 'upe-conecta-v1';
export const SCHEMA_VERSION = 1;

export const personTypes = ['Discente', 'Docente', 'Servidor'] as const;
export const personStages = ['Pré-ingresso', 'Vínculo ativo', 'Pós-graduação', 'Egresso'] as const;
export const taskStatuses = ['A fazer', 'Em andamento', 'Concluído'] as const;
export const taskPriorities = ['Alta', 'Média', 'Baixa'] as const;
export const ticketStatuses = ['Aberto', 'Em atendimento', 'Resolvido'] as const;
export const campaignStatuses = ['Rascunho', 'Programada'] as const;
export const teamRoles = ['Administrador', 'Responsável', 'Consulta'] as const;

/** Data no formato AAAA-MM-DD ou vazia. */
const isoDate = z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Data deve estar no formato AAAA-MM-DD');
// Sem valores padrão: o objeto validado precisa ser idêntico ao gravado pelo app atual.
const optionalText = z.string().optional();

export const historyEntrySchema = z.looseObject({ at: z.string(), text: z.string() });

export const personSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  type: z.string(),
  stage: z.string(),
  course: optionalText,
  period: optionalText,
  email: optionalText,
  personal: optionalText,
  phone: optionalText,
  birthday: isoDate.optional(),
  joined: isoDate.optional(),
  employment: optionalText,
  consent: z.boolean(),
  notes: optionalText,
  history: z.array(historyEntrySchema).optional(),
});

export const campaignSchema = z.looseObject({
  id: z.string(),
  title: z.string(),
  template: optionalText,
  scope: z.string(),
  stage: z.string(),
  course: z.string(),
  period: optionalText,
  subject: optionalText,
  body: optionalText,
  status: z.string(),
  date: optionalText,
  channel: z.string(),
  recipientIds: z.array(z.string()).optional(),
  createdAt: optionalText,
});

export const taskSchema = z.looseObject({
  id: z.string(),
  title: z.string(),
  owner: optionalText,
  ownerId: z.string().optional(),
  personId: optionalText,
  due: optionalText,
  priority: z.string(),
  status: z.string(),
  description: optionalText,
});

export const automationSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  description: optionalText,
  scope: optionalText,
  enabled: z.boolean(),
  lastRun: optionalText,
});

export const noticeSchema = z.looseObject({
  id: z.string(),
  title: z.string(),
  body: optionalText,
  scope: z.string(),
  createdAt: optionalText,
});

export const ticketSchema = z.looseObject({
  id: z.string(),
  title: z.string(),
  requester: optionalText,
  category: optionalText,
  status: z.string(),
  answer: optionalText,
  createdAt: optionalText,
});

export const auditEntrySchema = z.looseObject({
  id: z.string(),
  at: z.string(),
  action: z.string(),
  detail: optionalText,
  author: optionalText,
  entity: optionalText,
});

export const calendarEventSchema = z.looseObject({
  id: z.string(),
  title: z.string(),
  date: isoDate,
  time: optionalText,
  endTime: optionalText,
  owner: optionalText,
  location: optionalText,
  description: optionalText,
});

export const teamUserSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  email: optionalText,
  department: optionalText,
  position: optionalText,
  phone: optionalText,
  role: z.string(),
  status: z.string(),
  createdAt: optionalText,
});

export const templateSchema = z.looseObject({ subject: z.string(), body: z.string() });

export const settingsSchema = z.looseObject({ unit: z.string(), team: z.string() });

export const conectaStateSchema = z.looseObject({
  schema: z.literal(SCHEMA_VERSION),
  people: z.array(personSchema),
  campaigns: z.array(campaignSchema),
  tasks: z.array(taskSchema),
  automations: z.array(automationSchema),
  notices: z.array(noticeSchema),
  tickets: z.array(ticketSchema),
  audit: z.array(auditEntrySchema),
  settings: settingsSchema,
  // Coleções criadas pelos módulos adicionados depois (calendário, equipe, jornadas).
  calendarEvents: z.array(calendarEventSchema).optional(),
  teamUsers: z.array(teamUserSchema).optional(),
  currentTeamUserId: z.string().optional(),
  templateOverrides: z.record(z.string(), templateSchema).optional(),
});

export type Person = z.infer<typeof personSchema>;
export type Campaign = z.infer<typeof campaignSchema>;
export type Task = z.infer<typeof taskSchema>;
export type Automation = z.infer<typeof automationSchema>;
export type Notice = z.infer<typeof noticeSchema>;
export type Ticket = z.infer<typeof ticketSchema>;
export type AuditEntry = z.infer<typeof auditEntrySchema>;
export type CalendarEvent = z.infer<typeof calendarEventSchema>;
export type TeamUser = z.infer<typeof teamUserSchema>;
export type ConectaState = z.infer<typeof conectaStateSchema>;

/** Coleções com registros identificados por `id`. */
export type CollectionName =
  | 'people'
  | 'campaigns'
  | 'tasks'
  | 'automations'
  | 'notices'
  | 'tickets'
  | 'audit'
  | 'calendarEvents'
  | 'teamUsers';
