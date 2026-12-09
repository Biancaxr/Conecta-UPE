import {
  BarChart3,
  Bolt,
  CalendarDays,
  ClipboardList,
  Home,
  LifeBuoy,
  Megaphone,
  MessageSquare,
  Route,
  Settings,
  UserCog,
  Users,
  Radar,
  GraduationCap,
  Network,
  ListFilter,
  type LucideIcon,
} from 'lucide-react';

/**
 * Módulos do menu, na mesma ordem e com os mesmos nomes do app atual.
 * `path` existe só para o que já foi migrado; os demais abrem o app atual em /#<legacy>.
 * A cada fase, basta preencher `path` do módulo migrado.
 */
export interface AppModule {
  id: string;
  label: string;
  icon: LucideIcon;
  group: 'principal' | 'gestao';
  /** Rota no app novo (relativa a /novo/). */
  path?: string;
  /** Hash da tela no app atual. */
  legacy: string;
  /** Palavras extras para a central de comandos. */
  keywords?: string[];
}

export const modules: AppModule[] = [
  {id:'academic-portal',label:'Orientação e escuta',icon:BarChart3,group:'principal',path:'/orientacao',legacy:'academic-portal',keywords:['termometro','faq','guia','mural','plantoes','enquetes']},
  {id:'mail-notices',label:'Avisos por e-mail',icon:Megaphone,group:'principal',path:'/avisos',legacy:'mail-notices',keywords:['enviar','estudantes','smtp']},
  {id:'public-central',label:'Central e QR Code',icon:LifeBuoy,group:'principal',path:'/central-equipe',legacy:'public-central',keywords:['duvidas','qr','publica','atendimento']},
  { id: 'presentation', label: 'Apresentação', icon: Bolt, group: 'principal', path: '/demonstracao', legacy: 'presentation', keywords: ['demo','simular','restaurar','aluno','tv'] },
  { id: 'dashboard', label: 'Início', icon: Home, group: 'principal', path: '/', legacy: 'dashboard', keywords: ['inicio', 'painel', 'sinais'] },
  { id: 'radar', label: 'Radar', icon: Radar, group: 'principal', path: '/radar', legacy: 'radar', keywords: ['semestre', 'matricula', 'prazos'] },
  { id: 'opportunities', label: 'Oportunidades', icon: GraduationCap, group: 'principal', path: '/oportunidades', legacy: 'opportunities', keywords: ['bolsas', 'monitoria', 'estagio', 'editais'] },
  { id: 'extension', label: 'Extensão', icon: Network, group: 'principal', path: '/extensao', legacy: 'extension', keywords: ['projetos', 'parcerias', 'mapa', 'cursos'] },
  { id: 'segments', label: 'Segmentos', icon: ListFilter, group: 'gestao', path: '/segmentos', legacy: 'segments', keywords: ['publico', 'criterios'] },
  { id: 'calendar', label: 'Calendário', icon: CalendarDays, group: 'principal', path: '/calendario', legacy: 'calendar', keywords: ['agenda', 'evento', 'data'] },
  { id: 'people', label: 'Comunidade', icon: Users, group: 'principal', path: '/comunidade', legacy: 'people', keywords: ['pessoas', 'cadastro', 'aluno', 'docente', 'servidor'] },
  { id: 'journey', label: 'Jornadas', icon: Route, group: 'principal', path: '/jornadas', legacy: 'journey', keywords: ['laboratorio', 'regras', 'modelos'] },
  { id: 'campaigns', label: 'Campanhas', icon: Megaphone, group: 'principal', path: '/campanhas', legacy: 'campaigns', keywords: ['email', 'egressos', 'mensagens'] },
  { id: 'automation', label: 'Automações', icon: Bolt, group: 'principal', path: '/automacoes', legacy: 'automation', keywords: ['eventos', 'execucoes'] },
  { id: 'tasks', label: 'Processos', icon: ClipboardList, group: 'principal', path: '/processos', legacy: 'tasks', keywords: ['tarefas', 'prazo', 'responsavel'] },
  { id: 'knowledge', label: 'Atendimento', icon: LifeBuoy, group: 'principal', path: '/atendimento', legacy: 'knowledge', keywords: ['duvidas', 'chamados', 'perguntas'] },
  { id: 'notices', label: 'Canal UPE', icon: MessageSquare, group: 'principal', path: '/canal', legacy: 'notices', keywords: ['comunicados', 'mural'] },
  { id: 'reports', label: 'Indicadores', icon: BarChart3, group: 'gestao', path: '/indicadores', legacy: 'reports', keywords: ['relatorios', 'exportar'] },
  { id: 'team', label: 'Equipe', icon: UserCog, group: 'gestao', path: '/equipe', legacy: 'team', keywords: ['responsaveis', 'usuarios', 'perfis'] },
  { id: 'settings', label: 'Ajustes', icon: Settings, group: 'gestao', path: '/ajustes', legacy: 'settings', keywords: ['configuracoes', 'unidades', 'cursos'] },
];

/** Telas do app atual que não estão no menu, mas já existem no novo. */
export const legacyOnlyRoutes: Record<string, string> = { profile: '/perfil', audit: '/processos', historico: '/processos' };

export const hasLegacyApp = import.meta.env.BASE_URL !== '/';

/** Endereço do módulo no app atual (fica na raiz do mesmo servidor). */
export function legacyHref(module: Pick<AppModule, 'legacy'>): string {
  return hasLegacyApp ? `/#${module.legacy}` : `/em-preparacao/${module.legacy}`;
}

export function findModuleByPath(pathname: string): AppModule | undefined {
  if (!hasLegacyApp && pathname.startsWith('/em-preparacao/')) return modules.find((m) => m.legacy === pathname.split('/')[2]);
  return modules.find((m) => m.path && (m.path === '/' ? pathname === '/' : pathname.startsWith(m.path)));
}
