import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import {
  ArrowRight,
  CheckCheck,
  GraduationCap,
  ListFilter,
  Pencil,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import { today } from "@/domain/dates";
import { personStages, personTypes } from "@/data/schema";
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
  iso,
  useInstitutionRole,
  useOwners,
} from "./ui";
import { LinkPicker } from "./RadarPage";

interface Criteria {
  courses: string[];
  types: string[];
  stages: string[];
  minPeriod?: number;
  maxPeriod?: number;
}
interface AudienceRecord {
  id: string;
  title?: string;
  name?: string;
  description?: string;
  kind?: string;
  due_on?: string;
  criteria: Criteria;
  owner_id?: string;
}
interface Candidate {
  id: string;
  name: string;
  status: "eligible" | "needs_review" | "ineligible";
  reasons: string[];
  canContact: boolean;
  destination: string;
}
interface Audience {
  record: AudienceRecord;
  items: Candidate[];
  counts: { eligible: number; needsReview: number; contactable: number };
}
const emptyCriteria = (): Criteria => ({ courses: [], types: [], stages: [] });

function RecordForm({
  resource,
  record,
  onClose,
}: {
  resource: "opportunities" | "segments";
  record?: AudienceRecord;
  onClose: () => void;
}) {
  const { unitId, courses } = useInstitution(),
    owners = useOwners(),
    mutation = useInstitutionMutation();
  const [name, setName] = useState(record?.title || record?.name || ""),
    [description, setDescription] = useState(record?.description || ""),
    [kind, setKind] = useState(record?.kind || "Bolsa"),
    [due, setDue] = useState(iso(record?.due_on) || today()),
    [owner, setOwner] = useState(record?.owner_id || "");
  const [criteria, setCriteria] = useState<Criteria>(
    record?.criteria || emptyCriteria(),
  );
  const isOpportunity = resource === "opportunities";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    mutation.mutate(
      {
        path: `/v1/institution/${resource}${record ? `/${record.id}` : ""}`,
        method: record ? "PUT" : "POST",
        body: {
          unitId,
          name,
          title: name,
          description,
          kind,
          dueOn: due,
          ownerId: owner,
          criteria,
        },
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
              {record
                ? "Editar"
                : isOpportunity
                  ? "Cadastrar oportunidade"
                  : "Salvar segmento dinâmico"}
              {record ? (isOpportunity ? " oportunidade" : " segmento") : ""}
            </DialogTitle>
            <DialogDescription>
              Os critérios são aplicados aos vínculos que você pode consultar.
              Informações ausentes pedem conferência.
            </DialogDescription>
          </DialogHeader>
          <Field
            id="audience-name"
            label={isOpportunity ? "Nome da oportunidade" : "Nome do segmento"}
          >
            <Input
              id="audience-name"
              required
              maxLength={150}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          {isOpportunity && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Choice
                  id="opportunity-kind"
                  label="Tipo de oportunidade"
                  value={kind}
                  onChange={setKind}
                  options={["Bolsa", "Monitoria", "Estágio", "Extensão"].map(
                    (value) => ({ value, label: value }),
                  )}
                />
                <Field id="opportunity-due" label="Prazo da oportunidade">
                  <Input
                    id="opportunity-due"
                    type="date"
                    required
                    value={due}
                    onChange={(e) => setDue(e.target.value)}
                  />
                </Field>
              </div>
              <Choice
                id="opportunity-owner"
                label="Responsável pela oportunidade"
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
              <Field
                id="opportunity-description"
                label="Orientações e descrição"
              >
                <Textarea
                  id="opportunity-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={3000}
                />
              </Field>
            </>
          )}
          <div className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
            Deixe uma seleção vazia para não restringir esse critério. Curso e
            período precisam ser atendidos no mesmo vínculo.
          </div>
          <LinkPicker
            label="Cursos contemplados"
            items={courses.map((name) => ({ id: name, name }))}
            selected={criteria.courses}
            onChange={(courses) => setCriteria((c) => ({ ...c, courses }))}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <LinkPicker
              label="Vínculos elegíveis"
              items={[...personTypes, "Extensão", "Pesquisa"].map((name) => ({
                id: name,
                name,
              }))}
              selected={criteria.types}
              onChange={(types) => setCriteria((c) => ({ ...c, types }))}
            />
            <LinkPicker
              label="Etapas elegíveis"
              items={personStages.map((name) => ({ id: name, name }))}
              selected={criteria.stages}
              onChange={(stages) => setCriteria((c) => ({ ...c, stages }))}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="criteria-min" label="Período mínimo">
              <Input
                id="criteria-min"
                type="number"
                min={1}
                max={20}
                value={criteria.minPeriod ?? ""}
                onChange={(e) =>
                  setCriteria((c) => ({
                    ...c,
                    minPeriod: e.target.value
                      ? Number(e.target.value)
                      : undefined,
                  }))
                }
              />
            </Field>
            <Field id="criteria-max" label="Período máximo">
              <Input
                id="criteria-max"
                type="number"
                min={1}
                max={20}
                value={criteria.maxPeriod ?? ""}
                onChange={(e) =>
                  setCriteria((c) => ({
                    ...c,
                    maxPeriod: e.target.value
                      ? Number(e.target.value)
                      : undefined,
                  }))
                }
              />
            </Field>
          </div>
          <Feedback error={mutation.error || owners.error} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              Salvar {isOpportunity ? "oportunidade" : "segmento"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AudienceSheet({
  resource,
  id,
  onClose,
}: {
  resource: "opportunities" | "segments";
  id: string;
  onClose: () => void;
}) {
  const query = useInstitutionQuery<Audience>(`${resource}/${id}/audience`),
    mutation = useInstitutionMutation<{ id: string }>(),
    navigate = useNavigate(),
    { canEdit } = useInstitutionRole();
  const [selected, setSelected] = useState<string[]>([]),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState("review"),
    [draft, setDraft] = useState(false),
    [subject, setSubject] = useState(""),
    [body, setBody] = useState("");
  const data = query.data,
    title = data?.record.title || data?.record.name || "Revisar público",
    candidates =
      data?.items.filter(
        (p) =>
          (status === "all" ||
            (status === "review" && p.status !== "ineligible") ||
            p.status === status) &&
          p.name.toLowerCase().includes(search.toLowerCase()),
      ) || [];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    mutation.mutate(
      {
        path: `/v1/institution/${resource}/${id}/campaign`,
        body: {
          personIds: selected,
          subject: subject || title,
          body:
            body ||
            `Olá, {{primeiro_nome}}!\n\n${data?.record.description || title}`,
        },
      },
      { onSuccess: (c) => navigate(`/campanhas?campanha=${c.id}`) },
    );
  };
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-3xl">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>
            Critérios registrados, motivos de elegibilidade e revisão humana
            antes de criar uma campanha.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-5 px-6 pb-8">
          <QueryState pending={query.isPending} error={query.error} />
          {data && (
            <>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "Elegíveis", n: data.counts.eligible },
                  {
                    label: "Precisam de conferência",
                    n: data.counts.needsReview,
                  },
                  {
                    label: "Com consentimento e contato",
                    n: data.counts.contactable,
                  },
                ].map((k) => (
                  <div key={k.label} className="rounded-lg border p-3">
                    <p className="text-2xl font-semibold tabular-nums">{k.n}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {k.label}
                    </p>
                  </div>
                ))}
              </div>
              {data.record.due_on && (
                <p className="text-sm">
                  Prazo: <strong>{displayDate(data.record.due_on)}</strong>
                </p>
              )}
              <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                {data.record.description}
              </p>
              <div className="rounded-lg bg-muted p-3 text-sm">
                <p className="font-semibold">Critérios deste público</p>
                <p className="mt-1 text-muted-foreground">
                  {data.record.criteria.courses.length
                    ? `Cursos: ${data.record.criteria.courses.join(", ")}`
                    : "Todos os cursos"}{" "}
                  ·{" "}
                  {data.record.criteria.minPeriod ||
                  data.record.criteria.maxPeriod
                    ? `Períodos ${data.record.criteria.minPeriod || 1} a ${data.record.criteria.maxPeriod || 20}`
                    : "Sem restrição de período"}
                  {data.record.criteria.types.length
                    ? ` · ${data.record.criteria.types.join(", ")}`
                    : ""}
                  {data.record.criteria.stages.length
                    ? ` · ${data.record.criteria.stages.join(", ")}`
                    : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void query.refetch()}
                >
                  <RefreshCw aria-hidden />
                  Atualizar público
                </Button>
                {canEdit && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setSelected(
                        data.items
                          .filter(
                            (p) => p.status === "eligible" && p.canContact,
                          )
                          .map((p) => p.id),
                      )
                    }
                  >
                    <CheckCheck aria-hidden />
                    Selecionar elegíveis com consentimento
                  </Button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="audience-search" label="Buscar no público">
                  <Input
                    id="audience-search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </Field>
                <Choice
                  id="audience-status"
                  label="Situação de elegibilidade"
                  value={status}
                  onChange={setStatus}
                  options={[
                    { value: "review", label: "Elegíveis e conferência" },
                    { value: "all", label: "Todas as situações" },
                    { value: "eligible", label: "Elegíveis" },
                    { value: "needs_review", label: "Precisa de conferência" },
                    { value: "ineligible", label: "Fora dos critérios" },
                  ]}
                />
              </div>
              <ul className="space-y-3">
                {candidates.slice(0, 200).map((p) => (
                  <li key={p.id} className="rounded-lg border p-4">
                    <div className="flex items-start justify-between gap-3">
                      <label className="flex items-center gap-3 font-semibold">
                        {canEdit && (
                          <Checkbox
                            aria-label={`Selecionar ${p.name}`}
                            disabled={p.status !== "eligible" || !p.canContact}
                            checked={selected.includes(p.id)}
                            onCheckedChange={(checked) =>
                              setSelected(
                                checked
                                  ? [...selected, p.id]
                                  : selected.filter((id) => id !== p.id),
                              )
                            }
                          />
                        )}
                        <span>{p.name}</span>
                      </label>
                      <Badge
                        variant={
                          p.status === "eligible"
                            ? "success"
                            : p.status === "needs_review"
                              ? "warning"
                              : "muted"
                        }
                      >
                        {p.status === "eligible"
                          ? "Elegível"
                          : p.status === "needs_review"
                            ? "Precisa de conferência"
                            : "Fora dos critérios"}
                      </Badge>
                    </div>
                    <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
                      {p.reasons.map((r) => (
                        <li key={r}>• {r}</li>
                      ))}
                    </ul>
                    {!p.canContact && (
                      <p className="mt-2 text-xs font-medium text-warning-strong">
                        Sem consentimento ou contato elegível para campanha.
                      </p>
                    )}
                    <Link
                      to={`/comunidade?pessoa=${p.id}`}
                      className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary"
                    >
                      Conferir ficha
                      <ArrowRight className="size-3" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
              {!candidates.length && (
                <p className="text-sm text-muted-foreground">
                  Nenhuma pessoa nesta combinação de critérios.
                </p>
              )}
              {candidates.length > 200 && (
                <p className="text-xs text-muted-foreground">
                  Mostrando 200 pessoas. Refine a busca.
                </p>
              )}
              {canEdit && (
                <div className="sticky bottom-0 space-y-3 rounded-xl border bg-card p-4 shadow-md">
                  <p className="text-sm font-semibold">
                    {selected.length} pessoa(s) revisada(s) e selecionada(s)
                  </p>
                  <p className="text-xs text-muted-foreground">
                    A campanha será um rascunho. O público e o consentimento
                    serão verificados novamente; nenhum envio é automático.
                  </p>
                  <Button
                    disabled={!selected.length}
                    onClick={() => setDraft(true)}
                  >
                    Abrir rascunho de campanha
                    <ArrowRight aria-hidden />
                  </Button>
                </div>
              )}
              {draft && (
                <Dialog open onOpenChange={setDraft}>
                  <DialogContent>
                    <form onSubmit={submit} className="space-y-4">
                      <DialogHeader>
                        <DialogTitle>Preparar rascunho de campanha</DialogTitle>
                        <DialogDescription>
                          {selected.length} pessoa(s) selecionada(s). A
                          aprovação continua no módulo de Campanhas.
                        </DialogDescription>
                      </DialogHeader>
                      <Field id="draft-subject" label="Assunto do rascunho">
                        <Input
                          id="draft-subject"
                          value={subject}
                          placeholder={title}
                          onChange={(e) => setSubject(e.target.value)}
                          maxLength={180}
                        />
                      </Field>
                      <Field id="draft-body" label="Mensagem do rascunho">
                        <Textarea
                          id="draft-body"
                          value={body}
                          placeholder={`Olá, {{primeiro_nome}}!\n\n${data.record.description || title}`}
                          onChange={(e) => setBody(e.target.value)}
                          maxLength={5000}
                        />
                      </Field>
                      <Feedback error={mutation.error} />
                      <DialogFooter>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setDraft(false)}
                        >
                          Voltar à revisão
                        </Button>
                        <Button disabled={mutation.isPending}>
                          Salvar rascunho revisado
                        </Button>
                      </DialogFooter>
                    </form>
                  </DialogContent>
                </Dialog>
              )}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export default function AudiencePage({
  segments = false,
}: {
  segments?: boolean;
}) {
  const resource = segments ? "segments" : "opportunities",
    query = useInstitutionQuery<{ items: AudienceRecord[] }>(resource),
    { canEdit } = useInstitutionRole(),
    [params, setParams] = useSearchParams(),
    key = segments ? "segmento" : "oportunidade";
  const [form, setForm] = useState<AudienceRecord | null | undefined>(),
    search = params.get("q") || "",
    selected = params.get(key);
  const setParam = (k: string, v?: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: k === "q" || !v });
  };
  const items =
    query.data?.items.filter((r) =>
      (r.title || r.name || "").toLowerCase().includes(search.toLowerCase()),
    ) || [];
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          segments
            ? "INTELIGÊNCIA DE RELACIONAMENTO"
            : "PORTAS ABERTAS PARA A COMUNIDADE"
        }
        title={segments ? "Segmentos dinâmicos" : "Editais e oportunidades"}
        description={
          segments
            ? "Salve critérios, acompanhe o público atualizado e revise antes de abrir uma campanha."
            : "Bolsas, monitorias, estágios e extensão com critérios claros e acompanhamento humano."
        }
        actions={
          canEdit && (
            <Button onClick={() => setForm(null)}>
              <Plus aria-hidden />
              {segments ? "Salvar segmento" : "Cadastrar oportunidade"}
            </Button>
          )
        }
      />
      <div className="relative max-w-lg">
        <Search
          className="absolute left-3 top-3 size-4 text-muted-foreground"
          aria-hidden
        />
        <Input
          className="pl-9"
          aria-label={segments ? "Buscar segmentos" : "Buscar oportunidades"}
          placeholder="Buscar por nome…"
          value={search}
          onChange={(e) => setParam("q", e.target.value)}
        />
      </div>
      <QueryState
        pending={query.isPending}
        error={query.error}
        empty={!!query.data && !items.length}
      />
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.map((r) => (
          <li key={r.id}>
            <Card className="h-full">
              <CardContent className="space-y-4 pt-6">
                <div className="flex items-center justify-between">
                  <span className="grid size-10 place-items-center rounded-lg bg-accent text-primary">
                    {segments ? (
                      <ListFilter aria-hidden />
                    ) : (
                      <GraduationCap aria-hidden />
                    )}
                  </span>
                  <Badge variant="muted">{r.kind || "Público dinâmico"}</Badge>
                </div>
                <h2 className="text-lg font-semibold">{r.title || r.name}</h2>
                {r.due_on && (
                  <p className="text-sm text-muted-foreground">
                    Até {displayDate(r.due_on)}
                  </p>
                )}
                <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                  {r.description ||
                    "Critérios salvos e aplicados aos vínculos da comunidade."}
                </p>
                <div className="flex flex-wrap gap-1">
                  {r.criteria.courses.slice(0, 2).map((c) => (
                    <Badge key={c} variant="muted">
                      {c}
                    </Badge>
                  ))}
                  {(r.criteria.minPeriod || r.criteria.maxPeriod) && (
                    <Badge variant="muted">
                      {r.criteria.minPeriod || 1}º a{" "}
                      {r.criteria.maxPeriod || 20}º período
                    </Badge>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setParam(key, r.id)}>
                    Revisar público
                    <ArrowRight aria-hidden />
                  </Button>
                  {canEdit && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Editar ${r.title || r.name}`}
                      onClick={() => setForm(r)}
                    >
                      <Pencil aria-hidden />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
      {form !== undefined && (
        <RecordForm
          resource={resource}
          record={form || undefined}
          onClose={() => setForm(undefined)}
        />
      )}{" "}
      {selected && (
        <AudienceSheet
          key={selected}
          resource={resource}
          id={selected}
          onClose={() => setParam(key)}
        />
      )}
    </div>
  );
}
