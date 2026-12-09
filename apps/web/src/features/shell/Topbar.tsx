import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { ChevronDown, Menu, Search, ShieldCheck } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { hasLegacyApp, legacyHref, modules, type AppModule } from "./modules";
import { useCanManageTeam } from "@/features/team/data";
import { useInstitution } from "@/features/institution/context";
import { useProfileSheet } from "./profile-sheet-context";
import { useCurrentProfile } from "./useCurrentProfile";

const mainModules = [
  "dashboard",
  "radar",
  "people",
  "opportunities",
  "extension",
  "calendar",
  "tasks",
  "campaigns",
];
function ModuleLink({
  module,
  onClick,
}: {
  module: AppModule;
  onClick?: () => void;
}) {
  const Icon = module.icon;
  const content = (
    <>
      <Icon className="size-4 shrink-0" aria-hidden />
      <span>{module.label}</span>
      {!module.path && (
        <span className="sr-only">
          ({hasLegacyApp ? "app atual" : "em preparação"})
        </span>
      )}
    </>
  );
  return module.path ? (
    <NavLink
      to={module.path}
      end={module.path === "/"}
      onClick={onClick}
      className={({ isActive }) => `top-module ${isActive ? "is-active" : ""}`}
    >
      {content}
    </NavLink>
  ) : (
    <a className="top-module" href={legacyHref(module)} onClick={onClick}>
      {content}
    </a>
  );
}
export function Topbar({ onOpenCommands }: { onOpenCommands: () => void }) {
  const { pathname } = useLocation(),
    profile = useCurrentProfile(),
    { open, setOpen } = useProfileSheet(),
    canTeam = useCanManageTeam();
  const context = useInstitution();
  const [mobile, setMobile] = useState(false);
  useEffect(() => setMobile(false), [pathname]);
  const available = modules.filter((m) => m.id !== "team" || canTeam),
    primary = available.filter((m) => mainModules.includes(m.id)),
    more = available.filter((m) => !mainModules.includes(m.id));
  return (
    <header className="institution-header">
      <div className="institution-masthead">
        <Link
          to="/"
          className="flex shrink-0 items-center gap-4 rounded-md focus-visible:outline-white"
          aria-label="conecta. UNIVERSIDADE DE PERNAMBUCO · UPE Conecta, ir para o início"
        >
          <img
            src={`${import.meta.env.BASE_URL}upe-negativo.png`}
            alt=""
            className="h-10 w-auto sm:h-12"
          />
          <span className="border-l border-white/25 pl-4">
            <span className="block font-display text-xl font-bold tracking-tight sm:text-2xl">
              conecta<span className="text-brand-accent">.</span>
            </span>
            <span className="hidden text-xs font-medium tracking-[0.18em] sm:block text-white/75 sm:text-xs">
              UNIVERSIDADE DE PERNAMBUCO
            </span>
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            className="masthead-button hidden sm:inline-flex"
            onClick={onOpenCommands}
            aria-keyshortcuts="Control+K Meta+K /"
          >
            <Search aria-hidden />
            <span>Buscar no Conecta</span>
            <kbd className="ml-4 rounded border border-white/30 px-1.5 text-xs">
              ⌘ K
            </kbd>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="masthead-button sm:hidden"
            onClick={onOpenCommands}
            aria-label="Buscar pessoas ou módulos"
          >
            <Search aria-hidden />
          </Button>
          <Button
            variant="ghost"
            className="masthead-button h-11 px-2"
            onClick={(e) => setOpen(true, e.currentTarget)}
            aria-haspopup="dialog"
            aria-expanded={open}
          >
            <span className="sr-only">Abrir meu perfil </span>
            <Avatar className="size-8" aria-hidden>
              <AvatarFallback className="bg-card text-primary">
                {profile.initials}
              </AvatarFallback>
            </Avatar>
            <span className="hidden max-w-40 truncate text-left text-xs xl:block">
              {profile.name}
              <span className="block font-normal text-white/70">
                {profile.role}
              </span>
            </span>
            <ChevronDown className="hidden size-3 xl:block" aria-hidden />
          </Button>
          <Sheet open={mobile} onOpenChange={setMobile}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="masthead-button xl:hidden"
                aria-label="Abrir navegação"
              >
                <Menu aria-hidden />
              </Button>
            </SheetTrigger>
            <SheetContent side="top" className="max-h-[90dvh] overflow-y-auto">
              <SheetHeader>
                <SheetTitle>Navegação do Conecta</SheetTitle>
                <SheetDescription>
                  Todos os espaços de trabalho da equipe.
                </SheetDescription>
              </SheetHeader>
              <nav
                className="grid gap-1 px-4 pb-6 sm:grid-cols-2"
                aria-label="Navegação no celular"
              >
                {available.map((m) => (
                  <ModuleLink
                    key={m.id}
                    module={m}
                    onClick={() => setMobile(false)}
                  />
                ))}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
      <div className="institution-navigation">
        <nav
          className="hidden min-w-0 flex-1 items-center gap-0.5 xl:flex"
          aria-label="Navegação principal"
        >
          {primary.map((m) => (
            <ModuleLink key={m.id} module={m} />
          ))}
        </nav>
        <div className="hidden xl:block">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="text-sm">
                Mais módulos
                <ChevronDown aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              {more.map((m) => {
                const Icon = m.icon;
                const content = (
                  <>
                    <Icon aria-hidden />
                    {m.label}
                  </>
                );
                return (
                  <DropdownMenuItem asChild key={m.id}>
                    {m.path ? (
                      <Link to={m.path}>{content}</Link>
                    ) : (
                      <a href={legacyHref(m)}>{content}</a>
                    )}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <nav
          className="flex w-full gap-1 overflow-x-auto py-1 xl:hidden"
          aria-label="Acessos rápidos"
        >
          {primary.slice(0, 4).map((m) => (
            <ModuleLink key={m.id} module={m} />
          ))}
        </nav>
      </div>
      <div className="institution-context">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <Select
            value={context.unitId}
            onValueChange={context.setUnitId}
            disabled={context.loading || !!context.error}
          >
            <SelectTrigger
              aria-label="Campus ou unidade ativa"
              className="h-8 w-auto max-w-[min(80vw,360px)] border-0 bg-transparent px-0 text-xs font-semibold shadow-none"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {context.units.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="hidden text-xs text-muted-foreground xl:inline">
            Comunidade institucional compartilhada · históricos conforme acesso
            à unidade
          </span>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="size-3.5 text-success" aria-hidden />
          {profile.role}
        </span>
      </div>
      {context.error && (
        <p
          role="alert"
          className="bg-destructive/10 px-6 py-2 text-sm text-destructive"
        >
          {context.error}
        </p>
      )}
    </header>
  );
}
