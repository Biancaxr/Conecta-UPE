import { NavLink, useLocation } from 'react-router';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar';
import { useCanManageTeam } from '@/features/team/data';
import { today } from '@/domain/dates';
import { useTasks } from '@/features/operations/data';
import { findModuleByPath, hasLegacyApp, legacyHref, modules, type AppModule } from './modules';
import { UserButton } from './UserButton';

function ActiveIndicator() {
  const reduce = useReducedMotion();
  return (
    <motion.span
      layoutId="sidebar-active-indicator"
      transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 40 }}
      className="absolute inset-y-1 left-0 w-1 rounded-full bg-sidebar-indicator"
      aria-hidden
    />
  );
}

function ModuleItem({ module, active, badge }: { module: AppModule; active: boolean; badge?: number }) {
  const { setOpenMobile, isMobile } = useSidebar();
  const Icon = module.icon;
  const content = (
    <>
      <Icon aria-hidden />
      <span>{module.label}</span>
      {!module.path && (
        <>
          <ArrowUpRight className="ml-auto !size-3.5 opacity-60" aria-hidden />
          <span className="sr-only">({hasLegacyApp ? 'abre o app atual' : 'em preparação'})</span>
        </>
      )}
    </>
  );
  return (
    <SidebarMenuItem className="relative">
      {active && <ActiveIndicator />}
      <SidebarMenuButton
        asChild
        isActive={active}
        tooltip={module.path ? module.label : `${module.label} (${hasLegacyApp ? 'app atual' : 'em preparação'})`}
        className="h-10 text-sm"
      >
        {module.path ? (
          <NavLink to={module.path} end={module.path === '/'} onClick={() => isMobile && setOpenMobile(false)}>
            {content}
          </NavLink>
        ) : (
          <a href={legacyHref(module)}>{content}</a>
        )}
      </SidebarMenuButton>
      {!!badge && (
        <SidebarMenuBadge className="mr-5 bg-sidebar-indicator/20 text-sidebar-accent-foreground" aria-label={`${badge} com prazo vencido`}>
          {badge}
        </SidebarMenuBadge>
      )}
    </SidebarMenuItem>
  );
}

export function AppSidebar() {
  const { pathname } = useLocation();
  const tasks = useTasks();
  const overdue = tasks.status === 'ok' ? tasks.data.filter((t) => t.status !== 'Concluído' && (t.due ?? '') < today()).length : 0;
  const current = findModuleByPath(pathname);
  // Como no app atual, a Equipe só aparece para administradores.
  const canManageTeam = useCanManageTeam();

  const group = (id: AppModule['group'], label: string) => (
    <SidebarGroup>
      <SidebarGroupLabel className="text-xs tracking-[0.14em] text-sidebar-foreground/75">{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu className="gap-1">
          {modules
            .filter((m) => m.group === id && (m.id !== 'team' || canManageTeam))
            .map((m) => (
              <ModuleItem key={m.id} module={m} active={current?.id === m.id} badge={m.id === 'tasks' ? overdue : undefined} />
            ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );

  return (
    <Sidebar collapsible="icon" aria-label="Navegação principal">
      <SidebarHeader className="h-16 justify-center border-b border-sidebar-border px-4 group-data-[collapsible=icon]:px-2">
        <NavLink to="/" className="flex items-center gap-3 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
          <img
            src={`${import.meta.env.BASE_URL}upe-negativo.png`}
            alt=""
            className="h-8 w-auto shrink-0 group-data-[collapsible=icon]:h-6"
          />
          <span className="flex flex-col leading-none group-data-[collapsible=icon]:hidden">
            <span className="font-display text-xl font-bold text-sidebar-primary">
              conecta<span className="text-sidebar-indicator">.</span>
            </span>
            <span className="mt-1 text-xs tracking-[0.16em] text-sidebar-foreground/80">CRM ACADÊMICO</span>
          </span>
          <span className="sr-only">UPE Conecta, ir para o início</span>
        </NavLink>
      </SidebarHeader>
      <SidebarContent className="py-2">
        {group('principal', 'PRINCIPAL')}
        {group('gestao', 'GESTÃO')}
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border">
        <UserButton />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
