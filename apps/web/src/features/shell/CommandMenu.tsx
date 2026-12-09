import { useEffect } from "react";
import { useNavigate } from "react-router";
import { defaultFilter, useCommandState } from "cmdk";
import { Palette, User, UserPlus } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Kbd } from "@/components/ui/kbd";
import { useQuery } from "@tanstack/react-query";
import { useDataSource } from "@/data/source";
import { useConectaState } from "@/data/useConectaState";
import { apiJson } from "@/lib/api";
import { normalize } from "@/domain/dates";
import { hasLegacyApp, legacyHref, modules } from "./modules";
import { useCanManageTeam } from "@/features/team/data";
import { useCanEdit } from "@/features/operations/data";

const people = modules.find((m) => m.id === "people")!;

/** Busca sem diferenciar acentos: "referencia" encontra "referência" e vice-versa. */
const accentInsensitiveFilter = (
  value: string,
  search: string,
  keywords?: string[],
) =>
  defaultFilter(normalize(value), normalize(search), keywords?.map(normalize));

function isEditable(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return (
    !!el &&
    (el.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))
  );
}

/** Atalhos da central de comandos: Ctrl+K, Cmd+K e "/" (fora de campos de texto), como no app atual. */
export function useCommandShortcut(
  setOpen: (fn: (open: boolean) => boolean) => void,
) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        (event.key === "k" || event.key === "K") &&
        (event.metaKey || event.ctrlKey)
      ) {
        event.preventDefault();
        setOpen((open) => !open);
      } else if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isEditable(event.target)
      ) {
        event.preventDefault();
        setOpen(() => true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [setOpen]);
}

/** Pessoas só aparecem depois que algo é digitado, para não poluir a lista inicial. */
function PeopleResults({ run }: { run: (fn: () => void) => void }) {
  const navigate = useNavigate();
  const search = useCommandState((state) => state.search);
  const data = useConectaState();
  const source = useDataSource();
  const query = normalize(search.trim());
  const remote = useQuery({
    queryKey: ["institution", "search", search.trim()],
    queryFn: async () =>
      (
        await apiJson<{
          items: Array<{
            id: string;
            title: string;
            kind: string;
            href: string;
          }>;
        }>(`/v1/institution/search?q=${encodeURIComponent(search.trim())}`)
      ).items,
    enabled: source === "api" && query.length >= 2,
    staleTime: 10_000,
  });
  if (query.length < 2) return null;
  const matches =
    source === "api"
      ? (remote.data ?? [])
      : data.status === "ok"
        ? data.state.people
            .filter((p) =>
              normalize(`${p.name} ${p.email} ${p.personal}`).includes(query),
            )
            .slice(0, 5)
            .map((p) => ({
              id: p.id,
              title: p.name,
              kind: "Pessoa",
              href: `${people.path}?pessoa=${encodeURIComponent(p.id)}`,
            }))
        : [];
  if (!matches.length) return null;
  return (
    <CommandGroup heading="Pessoas, cursos, projetos e ações">
      {matches.map((p) => (
        <CommandItem
          key={p.kind + p.id}
          value={`${p.kind} ${p.id} ${p.title}`}
          keywords={[search]}
          onSelect={() => run(() => navigate(p.href))}
        >
          <User aria-hidden />
          <span className="flex flex-col">
            <span>{p.title}</span>
            <span className="text-xs text-muted-foreground">{p.kind}</span>
          </span>
        </CommandItem>
      ))}
    </CommandGroup>
  );
}

export function CommandMenu({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const canTeam = useCanManageTeam(),
    canEdit = useCanEdit();
  const run = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      filter={accentInsensitiveFilter}
      title="Central de comandos"
      description="Busque pessoas e módulos ou escolha uma ação."
    >
      <CommandInput placeholder="Experimente: campanha, egressos, Mariana…" />
      <CommandList className="max-h-[min(420px,60dvh)]">
        <CommandEmpty>
          Nada encontrado. Tente o nome de um módulo ou de uma pessoa.
        </CommandEmpty>
        <PeopleResults run={run} />
        <CommandGroup heading="Ir para">
          {modules
            .filter((m) => m.id !== "team" || canTeam)
            .map((m) => {
              const Icon = m.icon;
              return (
                <CommandItem
                  key={m.id}
                  value={`${m.label} ${m.keywords?.join(" ") ?? ""}`}
                  onSelect={() =>
                    run(() =>
                      m.path
                        ? navigate(m.path)
                        : window.location.assign(legacyHref(m)),
                    )
                  }
                >
                  <Icon aria-hidden />
                  <span>{m.label}</span>
                  {!m.path && (
                    <span className="ml-auto text-xs text-muted-foreground">
                      {hasLegacyApp ? "app atual" : "em preparação"}
                    </span>
                  )}
                </CommandItem>
              );
            })}
        </CommandGroup>
        <CommandGroup heading="Ações">
          {canEdit && (
            <CommandItem
              value="cadastrar pessoa novo aluno docente servidor"
              onSelect={() => run(() => navigate("/comunidade?novo=1"))}
            >
              <UserPlus aria-hidden />
              <span>Cadastrar uma pessoa</span>
            </CommandItem>
          )}
          <CommandItem
            value="meu perfil conta editar"
            onSelect={() => run(() => navigate("/perfil"))}
          >
            <User aria-hidden />
            <span>Editar meu perfil</span>
          </CommandItem>
        </CommandGroup>
        <CommandGroup heading="Novo frontend">
          <CommandItem
            value="referencia componentes tokens design"
            onSelect={() => run(() => navigate("/referencia"))}
          >
            <Palette aria-hidden />
            <span>Referência de componentes</span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
      <div className="flex items-center gap-4 border-t px-4 py-2 text-xs text-muted-foreground">
        <span>
          <Kbd>↑</Kbd> <Kbd>↓</Kbd> navegar
        </span>
        <span>
          <Kbd>↵</Kbd> abrir
        </span>
        <span className="ml-auto">
          <Kbd>Esc</Kbd> fechar
        </span>
      </div>
    </CommandDialog>
  );
}
