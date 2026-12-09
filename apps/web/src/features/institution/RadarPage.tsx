import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import {
  ArrowDownRight,
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  Radar,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { useTasks, useAllPeople } from "@/features/operations/data";
import { useCampaigns } from "@/features/campaigns/data";
import { useDataSource } from "@/data/source";
import { useConectaState } from "@/data/useConectaState";
import { calendarItems } from "@/domain/calendar";
import { today, toIsoDate } from "@/domain/dates";
import {
  useInstitution,
  useInstitutionMutation,
  useInstitutionQuery,
} from "./context";
import {
  Choice,
  Field,
  Feedback,
  QueryState,
  displayDate,
  useInstitutionRole,
  useOwners,
} from "./ui";

export interface RadarItem {
  id: string;
  kind: string;
  title: string;
  category: string;
  date: string;
  owner: string;
  href: string;
  personId?: string | null;
}
export interface RadarData {
  items: RadarItem[];
  pending: Array<Omit<RadarItem, "category">>;
  counts: {
    people: number;
    missingPersonal: number;
    openTasks: number;
    overdue: number;
    openTickets: number;
    scheduledCampaigns: number;
    pendingHandoffs: number;
  };
}
export const addDays = (value: string, n: number) => {
  const d = new Date(value + "T12:00:00");
  d.setDate(d.getDate() + n);
  return toIsoDate(d);
};
const monday = (value: string) => {
  const d = new Date(value + "T12:00:00");
  return addDays(value, -((d.getDay() + 6) % 7));
};
export function useRadar(start: string, end: string) {
  return useInstitutionQuery<RadarData>("radar", { start, end });
}

export function LinkPicker({
  label,
  items,
  selected,
  onChange,
}: {
  label: string;
  items: Array<{ id: string; name: string }>;
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const filtered = items.filter((i) =>
    i.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
  );
  return (
    <fieldset className="space-y-2 rounded-lg border p-3">
      <legend className="px-1 text-sm font-semibold">{label}</legend>
      <Input
        aria-label={`Buscar em ${label}`}
        placeholder="Buscar registros…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="max-h-36 space-y-2 overflow-y-auto">
        {filtered.slice(0, 200).map((i) => (
          <label className="flex items-start gap-2 text-sm" key={i.id}>
            <Checkbox
              checked={selected.includes(i.id)}
              onCheckedChange={(checked) =>
                onChange(
                  checked
                    ? [...selected, i.id]
                    : selected.filter((v) => v !== i.id),
                )
              }
            />
            <span>{i.name}</span>
          </label>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {selected.length} selecionado(s)
        {filtered.length > 200
          ? " · Refine a busca para ver mais registros."
          : ""}
      </p>
    </fieldset>
  );
}

function DeadlineForm({ onClose }: { onClose: () => void }) {
  const { unitId } = useInstitution(),
    mutation = useInstitutionMutation(),
    owners = useOwners(),
    people = useAllPeople(),
    tasks = useTasks(),
    campaigns = useCampaigns();
  const projects = useInstitutionQuery<{
      items: Array<{ id: string; title: string }>;
    }>("projects"),
    segments = useInstitutionQuery<{
      items: Array<{ id: string; name: string }>;
    }>("segments");
  const [title, setTitle] = useState(""),
    [kind, setKind] = useState("Matrícula"),
    [due, setDue] = useState(today()),
    [owner, setOwner] = useState(""),
    [description, setDescription] = useState(""),
    [segment, setSegment] = useState("");
  const [personIds, setPeople] = useState<string[]>([]),
    [taskIds, setTasks] = useState<string[]>([]),
    [campaignIds, setCampaigns] = useState<string[]>([]),
    [projectIds, setProjects] = useState<string[]>([]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    mutation.mutate(
      {
        path: "/v1/institution/deadlines",
        body: {
          unitId,
          title,
          kind,
          dueOn: due,
          ownerId: owner,
          description,
          segmentId: segment,
          personIds,
          taskIds,
          campaignIds,
          projectIds,
        },
      },
      {
        onSuccess: () => {
          toast.success("Prazo conectado ao Radar.");
          onClose();
        },
      },
    );
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Conectar prazo ao semestre</DialogTitle>
            <DialogDescription>
              Relacione uma data ao trabalho, ao público e às comunicações
              existentes.
            </DialogDescription>
          </DialogHeader>
          <Field id="deadline-title" label="Título do prazo">
            <Input
              id="deadline-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              maxLength={150}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Choice
              id="deadline-kind"
              label="Categoria"
              value={kind}
              onChange={setKind}
              options={["Matrícula", "Edital", "Extensão", "Evento"].map(
                (value) => ({ value, label: value }),
              )}
            />
            <Field id="deadline-due" label="Data limite">
              <Input
                id="deadline-due"
                type="date"
                required
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
            </Field>
            <Choice
              id="deadline-owner"
              label="Responsável"
              value={owner}
              onChange={setOwner}
              options={[
                { value: "", label: "Sem responsável" },
                ...(owners.data?.items ?? []).map((o) => ({
                  value: o.id,
                  label: o.name,
                })),
              ]}
            />
            <Choice
              id="deadline-segment"
              label="Segmento dinâmico"
              value={segment}
              onChange={setSegment}
              options={[
                { value: "", label: "Nenhum" },
                ...(segments.data?.items ?? []).map((s) => ({
                  value: s.id,
                  label: s.name,
                })),
              ]}
            />
          </div>
          <Field id="deadline-description" label="O que precisa acontecer">
            <Textarea
              id="deadline-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={3000}
            />
          </Field>
          <LinkPicker
            label="Pessoas a acompanhar"
            items={people.map((p) => ({ id: p.id, name: p.name }))}
            selected={personIds}
            onChange={setPeople}
          />
          <LinkPicker
            label="Processos relacionados"
            items={
              tasks.status === "ok"
                ? tasks.data.map((t) => ({ id: t.id, name: t.title }))
                : []
            }
            selected={taskIds}
            onChange={setTasks}
          />
          <LinkPicker
            label="Campanhas relacionadas"
            items={(campaigns.data ?? []).map((c) => ({
              id: c.id,
              name: c.title,
            }))}
            selected={campaignIds}
            onChange={setCampaigns}
          />
          <LinkPicker
            label="Projetos relacionados"
            items={(projects.data?.items ?? []).map((p) => ({
              id: p.id,
              name: p.title,
            }))}
            selected={projectIds}
            onChange={setProjects}
          />
          <Feedback
            error={
              mutation.error || owners.error || projects.error || segments.error
            }
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button disabled={mutation.isPending} type="submit">
              Salvar prazo
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface DeadlineDetail {
  record: { title: string; description: string; due_on: string; kind: string };
  owner: string;
  people: Array<{ id: string; name: string; personal_email?: string | null }>;
  tasks: Array<{ id: string; title: string; status: string }>;
  campaigns: Array<{ id: string; title: string; status: string }>;
  projects: Array<{ id: string; title: string }>;
  pendingCount: number;
}
function DeadlineSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const query = useInstitutionQuery<DeadlineDetail>(`deadlines/${id}`);
  const d = query.data;
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{d?.record.title || "Prazo do semestre"}</SheetTitle>
          <SheetDescription>
            Responsável, público e próximos movimentos ligados a este prazo.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-6 px-6 pb-8">
          <QueryState pending={query.isPending} error={query.error} />
          {d && (
            <>
              <div className="grid grid-cols-2 gap-4 rounded-lg bg-muted p-4">
                <div>
                  <p className="section-kicker">Responsável</p>
                  <p className="mt-1 font-semibold">{d.owner}</p>
                </div>
                <div>
                  <p className="section-kicker">Data limite</p>
                  <p className="mt-1 font-semibold">
                    {displayDate(d.record.due_on)}
                  </p>
                </div>
              </div>
              <p className="whitespace-pre-wrap text-sm">
                {d.record.description || "Sem orientação adicional registrada."}
              </p>
              <h3 className="font-semibold">
                O que falta fazer · {d.pendingCount}
              </h3>
              <ul className="space-y-2">
                {d.tasks.map((t) => (
                  <li key={t.id}>
                    <Link
                      className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm hover:bg-accent"
                      to={`/processos?processo=${t.id}`}
                    >
                      {t.title}
                      <Badge variant="muted">
                        {t.status === "completed" ? "Concluído" : "Em aberto"}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
              <h3 className="font-semibold">
                Pessoas que precisam de acompanhamento · {d.people.length}
              </h3>
              <ul className="space-y-2">
                {d.people.map((p) => (
                  <li key={p.id}>
                    <Link
                      className="flex items-center justify-between rounded-lg border p-3 text-sm font-medium hover:bg-accent"
                      to={`/comunidade?pessoa=${p.id}`}
                    >
                      {p.name}
                      <ArrowRight className="size-4" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
              {!d.people.length && (
                <p className="text-sm text-muted-foreground">
                  Nenhuma pessoa ou segmento relacionado.
                </p>
              )}
              <h3 className="font-semibold">Comunicações e projetos</h3>
              {d.campaigns.map((c) => (
                <Link
                  key={c.id}
                  className="block rounded-lg border p-3 text-sm hover:bg-accent"
                  to={`/campanhas?campanha=${c.id}`}
                >
                  {c.title} · Campanha
                  <ArrowDownRight className="ml-2 inline size-4" aria-hidden />
                </Link>
              ))}
              {d.projects.map((p) => (
                <Link
                  className="block rounded-lg border p-3 text-sm hover:bg-accent"
                  key={p.id}
                  to={`/extensao?projeto=${p.id}`}
                >
                  {p.title} · Extensão
                </Link>
              ))}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function RadarWorkspace({ home = false }: { home?: boolean }) {
  const [params, setParams] = useSearchParams(),
    [start, setStart] = useState(monday(today())),
    [form, setForm] = useState(false);
  const end = addDays(start, 27),
    query = useRadar(start, end),
    { units, unitId } = useInstitution(),
    { canEdit } = useInstitutionRole(),
    source = useDataSource(),
    local = useConectaState();
  const selected = params.get("prazo"),
    context = units.find((u) => u.id === unitId);
  let data = query.data;
  if (source !== "api" && local.status === "ok") {
    const s = local.state,
      items = calendarItems(s, start, end).map((i) => ({
        id: i.id,
        kind: i.category,
        title: i.title,
        category: i.category,
        date: i.date,
        owner: i.detail,
        href:
          i.action === "person"
            ? `/comunidade?pessoa=${i.id}`
            : i.action === "task-edit"
              ? `/processos?processo=${i.id}`
              : i.action === "campaign-preview"
                ? `/campanhas?campanha=${i.id}`
                : `/calendario?mes=${i.date.slice(0, 7)}`,
      }));
    const pending = s.tasks
      .filter((t) => t.status !== "Concluído" && t.due && t.due < today())
      .map((t) => ({
        id: t.id,
        kind: "task",
        title: t.title,
        date: t.due!,
        owner: t.owner || "",
        personId: t.personId,
        href: `/processos?processo=${t.id}`,
      }));
    data = {
      items,
      pending,
      counts: {
        people: s.people.length,
        missingPersonal: s.people.filter((p) => !p.personal).length,
        openTasks: s.tasks.filter((t) => t.status !== "Concluído").length,
        overdue: pending.length,
        openTickets: s.tickets.filter((t) => t.status !== "Resolvido").length,
        scheduledCampaigns: s.campaigns.filter((c) => c.status === "Programada")
          .length,
        pendingHandoffs: 0,
      },
    };
  }
  const setDeadline = (id?: string) => {
    const next = new URLSearchParams(params);
    if (id) next.set("prazo", id);
    else next.delete("prazo");
    setParams(next, { replace: !id });
  };
  const weeks = Array.from({ length: 4 }, (_, i) => addDays(start, i * 7));
  return (
    <div className="space-y-7">
      {home ? (
        <section className="semester-hero flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="mb-3 text-xs font-semibold tracking-[0.2em] text-white/70">
              CONECTA / ESPAÇO DE TRABALHO
            </p>
            <h1 className="text-sm font-semibold text-white/80">Início</h1>
            <h2 className="mt-2 text-3xl font-semibold leading-tight sm:text-4xl">
              O semestre passa por aqui
              <span className="text-brand-accent">.</span>
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/75">
              Pessoas, prazos e oportunidades. Uma visão compartilhada para
              cuidar de cada trajetória na UPE.
            </p>
          </div>
          <div className="space-y-3">
            <p className="text-xs font-medium text-white/75">{context?.name}</p>
            <Button asChild className="bg-card text-primary hover:bg-card/90">
              <Link to="/radar">
                Explorar Radar do semestre
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>
        </section>
      ) : (
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="section-kicker">PLANEJAMENTO ACADÊMICO</p>
            <h1 className="mt-2 text-3xl font-semibold">Radar do semestre</h1>
            <p className="mt-2 text-muted-foreground">
              Conecte datas ao público, aos responsáveis e às próximas ações.
            </p>
          </div>
          {canEdit && (
            <Button onClick={() => setForm(true)}>
              <Plus aria-hidden />
              Conectar prazo
            </Button>
          )}
        </div>
      )}
      {source !== "api" && (
        <Badge variant="warning">
          Demonstração · Dados fictícios deste navegador
        </Badge>
      )}
      {data && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: "Pessoas na comunidade",
              n: data.counts.people,
              sub: "Diretório institucional",
              href: "/comunidade",
            },
            {
              label: "Processos em aberto",
              n: data.counts.openTasks,
              sub: "No contexto consultado",
              href: "/processos",
            },
            {
              label: "Prazos vencidos",
              n: data.counts.overdue,
              sub: "Demandas que pedem atenção",
              href: "/radar",
            },
            {
              label: "Retornos pendentes",
              n: data.counts.pendingHandoffs,
              sub: "Passagens entre equipes",
              href: "/radar",
            },
          ].map((k) => (
            <Link
              key={k.label}
              to={k.href}
              className="rounded-xl border bg-card p-5 transition-shadow hover:shadow-md"
            >
              <p className="text-xs font-medium text-muted-foreground">
                {k.label}
              </p>
              <p className="mt-3 font-display text-3xl font-semibold tabular-nums">
                {k.n.toLocaleString("pt-BR")}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">{k.sub}</p>
            </Link>
          ))}
        </div>
      )}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section
          className="min-w-0 overflow-hidden rounded-xl border bg-card"
          aria-labelledby="radar-calendar"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
            <div>
              <p className="section-kicker">VISÃO DAS PRÓXIMAS SEMANAS</p>
              <h2 id="radar-calendar" className="mt-1 text-lg font-semibold">
                Calendário de trabalho
              </h2>
            </div>
            <div className="flex items-center gap-1">
              <Button
                size="icon-sm"
                variant="outline"
                aria-label="Quatro semanas anteriores"
                onClick={() => setStart(addDays(start, -28))}
              >
                <ChevronLeft aria-hidden />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setStart(monday(today()))}
              >
                Hoje
              </Button>
              <Button
                size="icon-sm"
                variant="outline"
                aria-label="Próximas quatro semanas"
                onClick={() => setStart(addDays(start, 28))}
              >
                <ChevronRight aria-hidden />
              </Button>
            </div>
          </div>
          {source === "api" && (
            <QueryState pending={query.isPending} error={query.error} />
          )}
          {weeks.map((week, index) => (
            <div className="week-band" key={week}>
              <div className="week-date">
                <p className="section-kicker">SEMANA {index + 1}</p>
                <p className="mt-1 text-sm font-semibold">
                  {displayDate(week)}
                </p>
                <p className="text-xs text-muted-foreground">
                  a {displayDate(addDays(week, 6))}
                </p>
              </div>
              <div
                className="min-w-0 overflow-x-auto"
                tabIndex={0}
                role="region"
                aria-label={`Agenda da semana de ${displayDate(week)}`}
              >
                <div className="grid min-w-[560px] grid-cols-7">
                  {Array.from({ length: 7 }, (_, i) => addDays(week, i)).map(
                    (day) => {
                      const records =
                          data?.items.filter((r) => r.date === day) || [],
                        isToday = day === today();
                      return (
                        <div
                          key={day}
                          className={`min-h-36 border-r border-border/60 p-2 last:border-r-0 ${isToday ? "bg-accent/50" : ""}`}
                        >
                          <p className="mb-3 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                            {new Date(day + "T12:00:00")
                              .toLocaleDateString("pt-BR", { weekday: "short" })
                              .replace(".", "")}
                            <span
                              className={`inline-flex size-6 items-center justify-center rounded-full text-xs ${isToday ? "bg-primary text-white" : "text-foreground"}`}
                            >
                              {Number(day.slice(8))}
                            </span>
                          </p>
                          {records.length ? (
                            records.slice(0, 3).map((r) =>
                              r.kind === "deadline" ? (
                                <button
                                  key={r.kind + r.id}
                                  onClick={() => setDeadline(r.id)}
                                  className="mb-2 block w-full rounded border-l-2 border-primary bg-accent p-2 text-left text-xs font-medium hover:bg-secondary"
                                >
                                  {r.title}
                                </button>
                              ) : (
                                <Link
                                  key={r.kind + r.id}
                                  to={r.href}
                                  className="mb-2 block rounded border-l-2 border-chart-4 bg-muted p-2 text-xs font-medium hover:bg-accent"
                                >
                                  {r.title}
                                </Link>
                              ),
                            )
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              —
                            </span>
                          )}
                          {records.length > 3 && (
                            <Link
                              className="text-xs font-semibold text-primary"
                              to={`/calendario?dia=${day}&mes=${day.slice(0, 7)}`}
                            >
                              +{records.length - 3} registros
                            </Link>
                          )}
                        </div>
                      );
                    },
                  )}
                </div>
              </div>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-4">
            <span className="text-xs text-muted-foreground">
              Processos · Campanhas · Eventos · Oportunidades
            </span>
            <Button asChild size="sm" variant="ghost">
              <Link to="/calendario">
                Abrir calendário completo
                <CalendarDays aria-hidden />
              </Link>
            </Button>
          </div>
        </section>
        <aside className="space-y-5">
          <Card>
            <CardContent className="space-y-4 pt-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Atenção da equipe</h2>
                <span className="flex size-6 items-center justify-center rounded-full bg-destructive/10 text-xs font-bold text-destructive">
                  {data?.pending.length ?? "—"}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Prazos de processos vencidos e encaminhamentos que aguardam
                retorno.
              </p>
              {data?.pending.length ? (
                <ul className="divide-y">
                  {data.pending.slice(0, 8).map((p) => (
                    <li key={p.kind + p.id} className="py-3">
                      <Link
                        className="block text-sm font-semibold hover:text-primary"
                        to={p.href}
                      >
                        {p.title}
                      </Link>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {p.owner} · {displayDate(p.date)}
                      </p>
                      {p.personId && (
                        <Link
                          to={`/comunidade?pessoa=${p.personId}`}
                          className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary"
                        >
                          Abrir ficha
                          <ArrowRight className="size-3" aria-hidden />
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">
                  {data
                    ? "Nenhuma pendência nos critérios acima."
                    : "Consultando pendências…"}
                </p>
              )}
              <Button asChild variant="outline" className="w-full">
                <Link to="/indicadores">
                  Consultar indicadores
                  <ArrowRight aria-hidden />
                </Link>
              </Button>
            </CardContent>
          </Card>
          <div className="rounded-xl border border-primary/15 bg-accent/60 p-5">
            <Radar className="size-6 text-primary" aria-hidden />
            <h2 className="mt-3 font-semibold">Conecte o próximo movimento</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Reúna o prazo, os processos e as pessoas em um único contexto.
            </p>
            {canEdit ? (
              <Button
                variant="outline"
                className="mt-4 w-full"
                onClick={() => setForm(true)}
              >
                <Plus aria-hidden />
                Conectar prazo
              </Button>
            ) : (
              <Button asChild variant="outline" className="mt-4 w-full">
                <Link to="/comunidade">
                  <Users aria-hidden />
                  Consultar comunidade
                </Link>
              </Button>
            )}
          </div>
        </aside>
      </div>
      {selected && source === "api" && (
        <DeadlineSheet id={selected} onClose={() => setDeadline()} />
      )}{" "}
      {form && <DeadlineForm onClose={() => setForm(false)} />}
    </div>
  );
}
export default function RadarPage() {
  return <RadarWorkspace />;
}
