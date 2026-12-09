import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  GitBranch,
  MessageSquarePlus,
  Plus,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiJson } from "@/lib/api";
import { useDataSource } from "@/data/source";
import { today } from "@/domain/dates";
import { useInstitution, useInstitutionMutation } from "./context";
import { addDays } from "./RadarPage";
import {
  Choice,
  Field,
  Feedback,
  QueryState,
  displayDate,
  useOwners,
  useInstitutionRole,
  iso,
} from "./ui";

interface Relationship {
  id: string;
  type: string;
  stage: string;
  course: string;
  period?: number;
  current: boolean;
  primary_current: boolean;
  unit_name: string;
  started_on?: string;
  ended_on?: string;
}
interface Interaction {
  id: string;
  unit_id: string;
  kind: string;
  body: string;
  occurred_at: string;
  unit_name: string;
  author_name: string;
}
interface Handoff {
  id: string;
  target_unit_id: string;
  source_name: string;
  target_name: string;
  owner_name: string;
  reason: string;
  due_on: string;
  status: string;
  response: string;
}
interface Workspace {
  relationships: Relationship[];
  interactions: Interaction[];
  handoffs: Handoff[];
  tasks: Array<{ id: string; title: string; status: string; due: string }>;
  updates: Array<{
    id: string;
    handoff_id: string;
    actor_name: string;
    status: string;
    response: string;
    occurred_at: string;
  }>;
}
const statusLabels: Record<string, string> = {
  awaiting: "Aguarda retorno",
  in_progress: "Em acompanhamento",
  closed: "Concluído",
};

function WorkspaceForm({
  personId,
  action,
  data,
  onClose,
}: {
  personId: string;
  action: "interaction" | "handoff" | "relationship" | Handoff;
  data: Workspace;
  onClose: () => void;
}) {
  const { unitId, units, courses } = useInstitution(),
    mutation = useInstitutionMutation();
  const [target, setTarget] = useState(
      typeof action === "object" ? action.target_unit_id : unitId,
    ),
    [owner, setOwner] = useState(""),
    [body, setBody] = useState(""),
    [due, setDue] = useState(addDays(today(), 2));
  const [kind, setKind] = useState("Atendimento"),
    [status, setStatus] = useState("in_progress"),
    [history, setHistory] = useState<string[]>([]);
  const [type, setType] = useState("Discente"),
    [stage, setStage] = useState("Vínculo ativo"),
    [course, setCourse] = useState(""),
    [period, setPeriod] = useState(""),
    [started, setStarted] = useState(""),
    [ended, setEnded] = useState("");
  const owners = useOwners(target);
  const title =
    typeof action === "object"
      ? "Registrar retorno"
      : action === "interaction"
        ? "Registrar interação"
        : action === "handoff"
          ? "Encaminhar acompanhamento"
          : "Adicionar vínculo acadêmico";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const path =
      typeof action === "object"
        ? `/v1/institution/handoffs/${action.id}/status`
        : `/v1/people/${personId}/${action === "interaction" ? "interactions" : action === "handoff" ? "handoffs" : "relationships"}`;
    const payload =
      typeof action === "object"
        ? { status, response: body }
        : action === "interaction"
          ? { unitId, kind, body }
          : action === "handoff"
            ? {
                sourceUnitId: unitId,
                targetUnitId: target,
                ownerId: owner,
                reason: body,
                dueOn: due,
                historyIds: history,
              }
            : {
                unitId,
                type,
                stage,
                course,
                period,
                startedOn: started,
                endedOn: ended,
              };
    mutation.mutate(
      { path, body: payload },
      {
        onSuccess: () => {
          toast.success("Registro salvo no histórico autorizado.");
          onClose();
        },
      },
    );
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              O cadastro principal e os registros anteriores serão preservados.
            </DialogDescription>
          </DialogHeader>
          {action === "interaction" && (
            <Choice
              id="interaction-kind"
              label="Tipo de interação"
              value={kind}
              onChange={setKind}
              options={[
                "Atendimento",
                "Telefone",
                "E-mail",
                "Reunião",
                "Orientação",
              ].map((value) => ({ value, label: value }))}
            />
          )}
          {action === "handoff" && (
            <>
              <Choice
                id="handoff-unit"
                label="Unidade de destino"
                value={target}
                onChange={(v) => {
                  setTarget(v);
                  setOwner("");
                }}
                options={units.map((u) => ({ value: u.id, label: u.name }))}
              />
              <Choice
                id="handoff-owner"
                label="Responsável pelo retorno"
                value={owner}
                onChange={setOwner}
                options={[
                  { value: "", label: "Selecione um responsável" },
                  ...(owners.data?.items ?? []).map((o) => ({
                    value: o.id,
                    label: `${o.name}${o.department ? ` · ${o.department}` : ""}`,
                  })),
                ]}
              />
              <Field id="handoff-due" label="Prazo do retorno">
                <Input
                  id="handoff-due"
                  required
                  type="date"
                  value={due}
                  onChange={(e) => setDue(e.target.value)}
                />
              </Field>
              <fieldset className="space-y-3 rounded-lg border p-3">
                <legend className="px-1 text-sm font-semibold">
                  Histórico a compartilhar
                </legend>
                <p className="text-xs text-muted-foreground">
                  Selecione somente as interações necessárias. A equipe de
                  destino precisa de acesso à unidade antes de receber o
                  histórico.
                </p>
                {data.interactions
                  .filter((i) => i.unit_id === unitId)
                  .map((i) => (
                    <label
                      key={i.id}
                      className="flex items-start gap-2 text-sm"
                    >
                      <Checkbox
                        checked={history.includes(i.id)}
                        onCheckedChange={(checked) =>
                          setHistory(
                            checked
                              ? [...history, i.id]
                              : history.filter((v) => v !== i.id),
                          )
                        }
                      />
                      <span className="line-clamp-3">
                        {i.kind} · {i.body}
                      </span>
                    </label>
                  ))}
              </fieldset>
              <Feedback error={owners.error} />
            </>
          )}
          {typeof action === "object" && (
            <Choice
              id="handoff-status"
              label="Situação do acompanhamento"
              value={status}
              onChange={setStatus}
              options={Object.entries(statusLabels).map(([value, label]) => ({
                value,
                label,
              }))}
            />
          )}
          {action === "relationship" ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Choice
                  id="relationship-type"
                  label="Tipo de vínculo adicional"
                  value={type}
                  onChange={setType}
                  options={[
                    "Discente",
                    "Docente",
                    "Servidor",
                    "Extensão",
                    "Pesquisa",
                  ].map((value) => ({ value, label: value }))}
                />
                <Choice
                  id="relationship-stage"
                  label="Etapa do vínculo adicional"
                  value={stage}
                  onChange={setStage}
                  options={[
                    "Pré-ingresso",
                    "Vínculo ativo",
                    "Pós-graduação",
                    "Egresso",
                  ].map((value) => ({ value, label: value }))}
                />
              </div>
              <Field id="relationship-course" label="Curso ou projeto">
                <Input
                  id="relationship-course"
                  required
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  list="registered-courses"
                  maxLength={100}
                />
                <datalist id="registered-courses">
                  {courses.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </Field>
              <Field
                id="relationship-period"
                label="Período do vínculo adicional"
              >
                <Input
                  id="relationship-period"
                  type="number"
                  min={1}
                  max={20}
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="relationship-start" label="Início do vínculo">
                  <Input
                    id="relationship-start"
                    type="date"
                    value={started}
                    onChange={(e) => setStarted(e.target.value)}
                  />
                </Field>
                <Field id="relationship-end" label="Término (se anterior)">
                  <Input
                    id="relationship-end"
                    type="date"
                    value={ended}
                    onChange={(e) => setEnded(e.target.value)}
                  />
                </Field>
              </div>
            </>
          ) : (
            <Field
              id="workspace-body"
              label={
                action === "handoff"
                  ? "Motivo do encaminhamento"
                  : typeof action === "object"
                    ? "Retorno registrado"
                    : "Descrição da interação"
              }
            >
              <Textarea
                id="workspace-body"
                required
                rows={4}
                maxLength={action === "interaction" ? 3000 : 2000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </Field>
          )}
          <p className="text-xs text-muted-foreground">
            Unidade de origem: {units.find((u) => u.id === unitId)?.name}.
          </p>
          <Feedback error={mutation.error} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              Salvar registro
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PersonWorkspace({ personId }: { personId: string }) {
  const source = useDataSource(),
    { canEdit } = useInstitutionRole(),
    { units } = useInstitution(),
    mutation = useInstitutionMutation();
  const query = useQuery({
    queryKey: ["person-workspace", personId],
    queryFn: () => apiJson<Workspace>(`/v1/people/${personId}/workspace`),
    enabled: source === "api",
    refetchOnWindowFocus: true,
    refetchInterval: 15000,
  });
  const [action, setAction] = useState<
    "interaction" | "handoff" | "relationship" | Handoff
  >();
  if (source !== "api") return null;
  const data = query.isError ? undefined : query.data;
  return (
    <section
      className="space-y-6 border-t pt-6"
      aria-label="Trajetória e acompanhamento"
    >
      <div className="flex items-center gap-2">
        <GitBranch className="size-4 text-primary" aria-hidden />
        <h3 className="font-semibold">Trajetória acadêmica</h3>
      </div>
      <QueryState pending={query.isPending} error={query.error} />
      {data && (
        <>
          <div className="space-y-3">
            {data.relationships.map((r) => (
              <div key={r.id} className="rounded-lg border p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">
                    {r.course || r.type}
                  </span>
                  <Badge variant={r.current ? "success" : "muted"}>
                    {r.current ? "Atual" : "Anterior / egresso"}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {r.type} · {r.stage}
                  {r.period ? ` · ${r.period}º período` : ""}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {r.unit_name}
                  {r.primary_current ? " · Vínculo principal" : ""}
                </p>
                {(r.started_on || r.ended_on) && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {r.started_on ? iso(r.started_on) : "Início não informado"}
                    {r.ended_on
                      ? ` a ${iso(r.ended_on)}`
                      : " · sem término registrado"}
                  </p>
                )}
                {canEdit && !r.primary_current && r.current && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mt-2"
                    disabled={mutation.isPending}
                    onClick={() =>
                      mutation.mutate({
                        path: `/v1/people/${personId}/relationships/${r.id}/close`,
                        body: { endedOn: today() },
                      })
                    }
                  >
                    Encerrar vínculo
                  </Button>
                )}
              </div>
            ))}
          </div>
          {canEdit && (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAction("relationship")}
              >
                <Plus aria-hidden />
                Adicionar vínculo
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAction("interaction")}
              >
                <MessageSquarePlus aria-hidden />
                Registrar interação
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAction("handoff")}
              >
                <Send aria-hidden />
                Encaminhar
              </Button>
            </div>
          )}
          <div className="space-y-3">
            <h3 className="font-semibold">Interações autorizadas</h3>
            {!data.interactions.length && (
              <p className="text-sm text-muted-foreground">
                Nenhuma interação registrada nas unidades que você pode
                consultar.
              </p>
            )}
            {data.interactions.map((i) => (
              <article
                key={i.id}
                className="rounded-lg border-l-2 border-primary bg-muted/50 p-3"
              >
                <p className="text-sm font-semibold">{i.kind}</p>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm">
                  {i.body}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {i.author_name} · {displayDate(i.occurred_at)} · {i.unit_name}
                </p>
              </article>
            ))}
          </div>
          <div className="space-y-3">
            <h3 className="font-semibold">Passagens entre equipes</h3>
            {!data.handoffs.length && (
              <p className="text-sm text-muted-foreground">
                Nenhum encaminhamento autorizado para esta pessoa.
              </p>
            )}
            {data.handoffs.map((h) => (
              <article key={h.id} className="space-y-2 rounded-lg border p-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="text-sm font-semibold">{h.owner_name}</span>
                  <Badge
                    variant={h.status === "closed" ? "success" : "warning"}
                  >
                    {statusLabels[h.status]}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {h.source_name} → {h.target_name} · até{" "}
                  {displayDate(h.due_on)}
                </p>
                <p className="whitespace-pre-wrap text-sm">{h.reason}</p>
                {data.updates
                  .filter((u) => u.handoff_id === h.id)
                  .map((u) => (
                    <p
                      key={u.id}
                      className="border-l pl-2 text-xs text-muted-foreground"
                    >
                      {u.actor_name} · {statusLabels[u.status]} · {u.response}
                    </p>
                  ))}
                {canEdit && units.some((u) => u.id === h.target_unit_id) && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setAction(h)}
                  >
                    Registrar retorno
                  </Button>
                )}
              </article>
            ))}
          </div>
          <div className="space-y-2">
            <h3 className="font-semibold">Processos e próximas ações</h3>
            {data.tasks
              .filter(
                (t) => t.status !== "completed" && t.status !== "cancelled",
              )
              .map((t) => (
                <Link
                  className="flex items-center justify-between rounded-lg border p-3 text-sm hover:bg-accent"
                  key={t.id}
                  to={`/processos?processo=${t.id}`}
                >
                  <span>
                    {t.title}
                    <span className="mt-1 block text-xs text-muted-foreground">
                      Prazo: {displayDate(t.due)}
                    </span>
                  </span>
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              ))}
          </div>
          <Feedback error={mutation.error} />
          {action && (
            <WorkspaceForm
              personId={personId}
              action={action}
              data={data}
              onClose={() => setAction(undefined)}
            />
          )}
        </>
      )}
    </section>
  );
}
