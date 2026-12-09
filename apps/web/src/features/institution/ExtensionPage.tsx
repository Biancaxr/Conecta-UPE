import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import {
  ArrowRight,
  Building2,
  List,
  Network,
  Plus,
  Users,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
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
import { PageHeader } from "@/components/app/PageHeader";
import { useAllPeople } from "@/features/operations/data";
import { useDataSource } from "@/data/source";
import { apiJson } from "@/lib/api";
import { today } from "@/domain/dates";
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
  iso,
} from "./ui";
import { LinkPicker } from "./RadarPage";

interface Partner {
  id: string;
  name: string;
  kind: string;
  city: string;
}
interface Project {
  id: string;
  unit_id: string;
  title: string;
  description: string;
  course: string;
  owner_name?: string;
  status: string;
  units: Array<{ id: string; name: string }>;
  partners: Partner[];
  participant_count: number;
}
interface ProjectDetail extends Project {
  participants: Array<{
    id: string;
    person_id: string;
    name: string;
    status: string;
  }>;
  events: Array<{ id: string; title: string; event_date: string }>;
}

function NetworkForm({
  kind,
  onClose,
}: {
  kind: "project" | "partner";
  onClose: () => void;
}) {
  const { unitId, units, courses } = useInstitution(),
    mutation = useInstitutionMutation(),
    owners = useOwners(),
    partners = useInstitutionQuery<{ items: Partner[] }>("partners"),
    source = useDataSource();
  const events = useQuery({
    queryKey: ["network-events"],
    queryFn: () =>
      apiJson<{ items: Array<{ id: string; title: string }> }>(
        `/v1/calendar-events?start=${today().slice(0, 4)}-01-01&end=${today().slice(0, 4)}-12-31`,
      ),
    enabled: source === "api",
  });
  const [name, setName] = useState(""),
    [description, setDescription] = useState(""),
    [course, setCourse] = useState(""),
    [owner, setOwner] = useState(""),
    [city, setCity] = useState("");
  const [unitIds, setUnits] = useState<string[]>([unitId]),
    [partnerIds, setPartners] = useState<string[]>([]),
    [eventIds, setEvents] = useState<string[]>([]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    mutation.mutate(
      {
        path: `/v1/institution/${kind === "project" ? "projects" : "partners"}`,
        body:
          kind === "project"
            ? {
                unitId,
                title: name,
                description,
                course,
                ownerId: owner,
                unitIds,
                partnerIds,
                eventIds,
              }
            : { unitId, name, city },
      },
      { onSuccess: onClose },
    );
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>
              {kind === "project"
                ? "Cadastrar projeto de extensão"
                : "Cadastrar organização parceira"}
            </DialogTitle>
            <DialogDescription>
              Use as unidades, cursos e eventos registrados. Nenhum dado
              ilustrativo será acrescentado.
            </DialogDescription>
          </DialogHeader>
          <Field
            id="network-name"
            label={
              kind === "project" ? "Nome do projeto" : "Nome da organização"
            }
          >
            <Input
              id="network-name"
              required
              maxLength={150}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          {kind === "project" ? (
            <>
              <Field
                id="network-description"
                label="Objetivo e ações previstas"
              >
                <Textarea
                  id="network-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={3000}
                />
              </Field>
              <Field id="network-course" label="Curso relacionado">
                <Input
                  id="network-course"
                  list="network-course-options"
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  maxLength={100}
                />
                <datalist id="network-course-options">
                  {courses.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </Field>
              <Choice
                id="network-owner"
                label="Responsável pelo projeto"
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
              <LinkPicker
                label="Unidades envolvidas"
                items={units}
                selected={unitIds}
                onChange={setUnits}
              />
              <LinkPicker
                label="Organizações parceiras"
                items={partners.data?.items ?? []}
                selected={partnerIds}
                onChange={setPartners}
              />
              <LinkPicker
                label="Eventos relacionados neste ano"
                items={(events.data?.items ?? []).map((e) => ({
                  id: e.id,
                  name: e.title,
                }))}
                selected={eventIds}
                onChange={setEvents}
              />
            </>
          ) : (
            <Field id="partner-city" label="Município da organização">
              <Input
                id="partner-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                maxLength={100}
              />
            </Field>
          )}
          <Feedback
            error={
              mutation.error || owners.error || partners.error || events.error
            }
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button disabled={mutation.isPending}>
              Salvar {kind === "project" ? "projeto" : "parceiro"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ProjectSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const query = useInstitutionQuery<ProjectDetail>(`projects/${id}`),
    people = useAllPeople(),
    { canEdit } = useInstitutionRole(),
    { units } = useInstitution(),
    mutation = useInstitutionMutation();
  const [personId, setPerson] = useState(""),
    [status, setStatus] = useState("confirmed");
  const p = query.data,
    editable = canEdit && units.some((u) => u.id === p?.unit_id);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    mutation.mutate(
      {
        path: `/v1/institution/projects/${id}/participants`,
        body: { personId, status },
      },
      { onSuccess: () => setPerson("") },
    );
  };
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{p?.title || "Projeto de extensão"}</SheetTitle>
          <SheetDescription>
            Participantes, vínculos e ações previstas neste projeto.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-5 px-6 pb-8">
          <QueryState pending={query.isPending} error={query.error} />
          {p && (
            <>
              <Badge variant="muted">{p.course || "Curso não associado"}</Badge>
              <p className="whitespace-pre-wrap text-sm leading-relaxed">
                {p.description || "Sem ações adicionais descritas."}
              </p>
              <h3 className="font-semibold">Quem participa ou já participou</h3>
              <ul className="space-y-2">
                {p.participants.map((a) => (
                  <li key={a.id}>
                    <Link
                      className="flex items-center justify-between rounded-lg border p-3 text-sm hover:bg-accent"
                      to={`/comunidade?pessoa=${a.person_id}`}
                    >
                      <span>{a.name}</span>
                      <Badge
                        variant={a.status === "invited" ? "muted" : "success"}
                      >
                        {a.status === "invited"
                          ? "Convidado"
                          : a.status === "completed"
                            ? "Participação concluída"
                            : "Confirmado"}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
              {!p.participants.length && (
                <p className="text-sm text-muted-foreground">
                  Nenhuma participação registrada.
                </p>
              )}
              {editable && (
                <form
                  onSubmit={submit}
                  className="space-y-3 rounded-xl border p-4"
                >
                  <h3 className="font-semibold">Registrar participação</h3>
                  <Choice
                    id="project-person"
                    label="Pessoa participante"
                    value={personId}
                    onChange={setPerson}
                    options={[
                      { value: "", label: "Selecione uma pessoa" },
                      ...people.map((p) => ({ value: p.id, label: p.name })),
                    ]}
                  />
                  <Choice
                    id="project-participation"
                    label="Situação da participação"
                    value={status}
                    onChange={setStatus}
                    options={[
                      { value: "invited", label: "Convidado" },
                      { value: "confirmed", label: "Confirmado" },
                      { value: "completed", label: "Participação concluída" },
                    ]}
                  />
                  <p className="text-xs text-muted-foreground">
                    Confirmações geram um evento registrado. Se a regra da
                    unidade estiver ativa, ele acrescenta um vínculo de extensão
                    sem alterar o cadastro principal.
                  </p>
                  <Feedback error={mutation.error} />
                  <Button disabled={!personId || mutation.isPending}>
                    Salvar participação
                  </Button>
                </form>
              )}
              <h3 className="font-semibold">Próximas ações e eventos</h3>
              {p.events.map((e) => (
                <Link
                  key={e.id}
                  to={`/calendario?mes=${iso(e.event_date).slice(0, 7)}&dia=${iso(e.event_date)}`}
                  className="block rounded-lg border p-3 text-sm hover:bg-accent"
                >
                  {e.title} · {displayDate(e.event_date)}
                </Link>
              ))}
              {!p.events.length && (
                <p className="text-sm text-muted-foreground">
                  Nenhum evento relacionado.
                </p>
              )}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export default function ExtensionPage() {
  const query = useInstitutionQuery<{ items: Project[] }>("projects"),
    partners = useInstitutionQuery<{ items: Partner[] }>("partners"),
    { canEdit } = useInstitutionRole(),
    [params, setParams] = useSearchParams();
  const [view, setView] = useState("network"),
    [form, setForm] = useState<"project" | "partner">();
  const search = params.get("busca") || "",
    selected = params.get("projeto");
  const setParam = (key: string, value?: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: key === "busca" || !value });
  };
  const projects =
    query.data?.items.filter((p) =>
      `${p.title} ${p.course} ${p.partners.map((o) => o.name).join(" ")}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    ) || [];
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="CONHECIMENTO QUE ENCONTRA O TERRITÓRIO"
        title="Extensão e parcerias"
        description="Explore as relações entre unidades, cursos, projetos, eventos e organizações. A rede mostra apenas conexões cadastradas."
        actions={
          canEdit && (
            <>
              <Button variant="outline" onClick={() => setForm("partner")}>
                <Building2 aria-hidden />
                Cadastrar parceiro
              </Button>
              <Button onClick={() => setForm("project")}>
                <Plus aria-hidden />
                Cadastrar projeto
              </Button>
            </>
          )
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input
          className="max-w-md"
          aria-label="Buscar projetos, cursos ou parceiros"
          placeholder="Buscar projeto, curso ou organização…"
          value={search}
          onChange={(e) => setParam("busca", e.target.value)}
        />
        <div className="flex gap-1 rounded-lg border bg-card p-1">
          <Button
            variant={view === "network" ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={view === "network"}
            onClick={() => setView("network")}
          >
            <Network aria-hidden />
            Rede de conexões
          </Button>
          <Button
            variant={view === "list" ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={view === "list"}
            onClick={() => setView("list")}
          >
            <List aria-hidden />
            Lista
          </Button>
        </div>
      </div>
      <QueryState
        pending={query.isPending}
        error={query.error}
        empty={!!query.data && !projects.length}
      />
      <div
        className={
          view === "network" ? "space-y-5" : "grid gap-4 md:grid-cols-2"
        }
      >
        {projects.map((p) =>
          view === "network" ? (
            <article className="rounded-xl border bg-card p-5" key={p.id}>
              <div className="hidden grid-cols-[1fr_2rem_1.4fr_2rem_1fr] items-center gap-3 md:grid">
                <div className="space-y-2">
                  {p.units.map((u) => (
                    <div
                      key={u.id}
                      className="rounded-lg border bg-muted/50 p-3 text-xs"
                    >
                      <Building2
                        className="mb-2 size-4 text-primary"
                        aria-hidden
                      />
                      {u.name}
                    </div>
                  ))}
                  <div className="rounded-lg border p-3 text-xs font-medium">
                    {p.course || "Curso não associado"}
                  </div>
                </div>
                <span className="h-px w-full bg-border" aria-hidden />
                <button
                  className="rounded-xl border border-primary/20 bg-accent/50 p-5 text-left transition-shadow hover:shadow-md"
                  onClick={() => setParam("projeto", p.id)}
                >
                  <Network className="size-5 text-primary" aria-hidden />
                  <h2 className="mt-3 text-lg font-semibold">{p.title}</h2>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {p.owner_name || "Sem responsável"}
                  </p>
                  <p className="mt-4 flex items-center gap-2 text-xs font-medium">
                    <Users className="size-4" aria-hidden />
                    {p.participant_count} participante(s)
                  </p>
                </button>
                <span className="h-px w-full bg-border" aria-hidden />
                <div className="space-y-2">
                  {p.partners.map((o) => (
                    <div
                      key={o.id}
                      className="rounded-lg border p-3 text-xs font-medium"
                    >
                      {o.name}
                      <span className="mt-1 block font-normal text-muted-foreground">
                        {o.city || "Organização parceira"}
                      </span>
                    </div>
                  ))}
                  {!p.partners.length && (
                    <p className="text-xs text-muted-foreground">
                      Nenhuma parceria associada.
                    </p>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="w-full"
                    onClick={() => setParam("projeto", p.id)}
                  >
                    Ações e eventos
                    <ArrowRight aria-hidden />
                  </Button>
                </div>
              </div>
              <div className="md:hidden">
                <p className="section-kicker">{p.course || "EXTENSÃO"}</p>
                <h2 className="mt-2 text-lg font-semibold">{p.title}</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  {p.units.map((u) => u.name).join(" · ")}
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {p.partners.map((o) => o.name).join(" · ") ||
                    "Sem parceria associada"}
                </p>
                <Button
                  variant="outline"
                  className="mt-4"
                  onClick={() => setParam("projeto", p.id)}
                >
                  Abrir projeto
                  <ArrowRight aria-hidden />
                </Button>
              </div>
            </article>
          ) : (
            <Card key={p.id}>
              <CardContent className="space-y-3 pt-5">
                <p className="section-kicker">{p.course || "EXTENSÃO"}</p>
                <h2 className="text-lg font-semibold">{p.title}</h2>
                <p className="text-sm text-muted-foreground">
                  {p.units.map((u) => u.name).join(" · ")}
                </p>
                <p className="line-clamp-3 text-sm text-muted-foreground">
                  {p.description}
                </p>
                <p className="text-xs text-muted-foreground">
                  {p.partners.map((o) => o.name).join(" · ") ||
                    "Sem parceria associada"}{" "}
                  · {p.participant_count} participante(s)
                </p>
                <Button
                  variant="outline"
                  onClick={() => setParam("projeto", p.id)}
                >
                  Abrir projeto
                  <ArrowRight aria-hidden />
                </Button>
              </CardContent>
            </Card>
          ),
        )}
      </div>
      {!!partners.data?.items.length && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Organizações cadastradas</h2>
          <div className="flex flex-wrap gap-2">
            {partners.data.items.map((p) => (
              <Badge variant="muted" key={p.id}>
                {p.name}
                {p.city ? ` · ${p.city}` : ""}
              </Badge>
            ))}
          </div>
        </section>
      )}
      {form && <NetworkForm kind={form} onClose={() => setForm(undefined)} />}{" "}
      {selected && (
        <ProjectSheet
          key={selected}
          id={selected}
          onClose={() => setParam("projeto")}
        />
      )}
    </div>
  );
}
