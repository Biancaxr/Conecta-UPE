import {
  useEffect,
  useState,
  useId,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiJson } from "@/lib/api";
import { useSession } from "@/features/auth/session";
import { Button as UiButton } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageHeader } from "@/components/app/PageHeader";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import type { Scenario, Template, Person } from "./types";

function Button(props: React.ComponentProps<typeof UiButton>) {
  return (
    <UiButton
      {...props}
      className={`h-auto min-h-9 max-w-full whitespace-normal [overflow-wrap:anywhere] ${props.className || ""}`}
    />
  );
}

function Box({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardContent className="space-y-4 py-5">
        <h2 className="text-lg font-semibold">{title}</h2>
        {children}
      </CardContent>
    </Card>
  );
}
function Field({
  name,
  label,
  value = "",
  type = "text",
  required = true,
}: {
  name: string;
  label: string;
  value?: string;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="grid gap-2 text-sm font-medium">
      {label}
      <Input
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        maxLength={type === "text" ? 160 : undefined}
      />
    </label>
  );
}
function Text({
  name,
  label,
  value = "",
}: {
  name: string;
  label: string;
  value?: string;
}) {
  return (
    <label className="grid gap-2 text-sm font-medium">
      {label}
      <Textarea name={name} defaultValue={value} required maxLength={2000} />
    </label>
  );
}
function Pick({
  name,
  label,
  options,
  value,
}: {
  name: string;
  label: string;
  options: [string, string][];
  value?: string;
}) {
  const selectId = useId();
  return (
    <div className="grid gap-2 text-sm font-medium">
      <label htmlFor={selectId}>{label}</label>
      <select
        id={selectId}
        name={name}
        defaultValue={value}
        className="h-10 w-full min-w-0 rounded-md border bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-primary"
      >
        {options.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </div>
  );
}
const status: Record<string, string> = {
  draft: "Rascunho",
  approved: "Aprovada",
  simulated: "Envio simulado",
  failed: "Falha simulada",
  delivered: "Entregue · simulado",
  ignored: "Ignorada",
  open: "Aberto",
  resolved: "Respondido",
  invited: "Convite simulado",
  answered: "Respondida",
  pending: "Aguardando revisão",
  rejected: "Recusada",
  todo: "A fazer",
  in_progress: "Em andamento",
  completed: "Concluído",
};
const formValues = (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget)) as Record<
    string,
    string
  >;
};
function JourneyForm({
  person,
  date,
  send,
}: {
  person: Person;
  date: string;
  send: (action: string, body: Record<string, unknown>) => void;
}) {
  const [stage, setStage] = useState(person.journey_stage);
  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        const b = formValues(e);
        send("person.stage", {
          ...b,
          id: person.id,
          keepCurrent: b.keepCurrent === "on",
        });
      }}
    >
      <label className="grid gap-2 text-sm font-medium">
        Próxima etapa de {person.name}
        <select
          className="h-10 min-w-0 rounded border bg-background px-3"
          name="stage"
          value={stage}
          onChange={(e) => setStage(e.target.value)}
        >
          {["Pré-ingresso", "Vínculo ativo", "Egresso", "Pós-graduação"].map(
            (v) => (
              <option key={v}>{v}</option>
            ),
          )}
        </select>
      </label>
      <Field
        name="course"
        label={`Curso de ${person.name}`}
        value={person.course_or_department}
      />
      {stage === "Pré-ingresso" && (
        <Field
          name="interest"
          label={`Área de interesse de ${person.name}`}
          required={false}
        />
      )}
      {stage === "Vínculo ativo" && (
        <Field
          name="period"
          label={`Período de ${person.name}`}
          value={String(person.academic_period || 1)}
          type="number"
        />
      )}
      {stage === "Egresso" && (
        <Field
          name="graduated"
          label={`Conclusão de ${person.name}`}
          type="date"
          value={person.graduated || date}
        />
      )}
      {stage === "Pós-graduação" && (
        <label className="flex items-center gap-2 text-sm">
          <input name="keepCurrent" type="checkbox" defaultChecked />
          Manter outros vínculos atuais
        </label>
      )}
      <Button type="submit">Registrar vínculo na trajetória</Button>
    </form>
  );
}
function Preview({
  template,
  person,
}: {
  template: Template;
  person?: Person;
}) {
  return (
    <article
      className="overflow-hidden rounded-xl border bg-card text-slate-900"
      aria-label="Prévia do cartão"
    >
      <div
        className="p-5 text-white"
        style={{ backgroundColor: template.color }}
      >
        <img
          src={`${import.meta.env.BASE_URL}upe-negativo.png`}
          onError={(e) => {
            e.currentTarget.hidden = true;
          }}
          alt="Universidade de Pernambuco"
          className="mb-5 h-12 w-auto"
        />
        <p className="text-xs uppercase tracking-widest">
          Cartão demonstrativo
        </p>
        <p className="mt-3 text-2xl font-semibold">{template.occasion}</p>
      </div>
      <div className="space-y-4 p-5">
        <h3 className="text-lg font-semibold">{template.title}</h3>
        <p className="whitespace-pre-wrap">
          {template.body.replaceAll(
            "{{primeiro_nome}}",
            person?.name.split(" ")[0] || "Ana",
          )}
        </p>
        <p className="text-sm">{template.signature}</p>
        <p className="text-xs text-slate-600">
          Prévia fictícia · nenhum e-mail será enviado.
        </p>
      </div>
    </article>
  );
}

export default function DemoPage() {
  const [params] = useSearchParams(),
    tab = params.get("aba") || "campanhas",
    client = useQueryClient(),
    session = useSession();
  const role =
    session.data?.mode === "authenticated" ? session.data.user.role : "";
  const allowed = role === "admin" || role === "manager";
  const query = useQuery({
    queryKey: ["presentation"],
    queryFn: () => apiJson<{ state: Scenario }>("/v1/demo"),
    enabled: allowed,
    refetchOnWindowFocus: false,
  });
  const mutation = useMutation({
    mutationFn: ({
      action,
      body,
    }: {
      action: string;
      body: Record<string, unknown>;
    }) =>
      apiJson<{ state: Scenario }>("/v1/demo/" + action, {
        method: "POST",
        body,
      }),
    onSuccess: (data) => {
      client.setQueryData(["presentation"], data);
      toast.success("Cenário demonstrativo atualizado.");
    },
  });
  const [reset, setReset] = useState(false),
    [selected, setSelected] = useState<string[]>([]),
    [student, setStudent] = useState(""),
    [filter, setFilter] = useState("Todos"),
    [period, setPeriod] = useState(""),
    [type, setType] = useState("Todos"),
    [rotation, setRotation] = useState(0);
  const s = query.data?.state;
  const send = (action: string, body: Record<string, unknown> = {}) =>
    mutation.mutate({ action, body });
  useEffect(() => {
    if (tab !== "tv") return;
    const timer = setInterval(() => setRotation((v) => v + 1), 7000);
    return () => clearInterval(timer);
  }, [tab]);
  if (!allowed)
    return (
      <PageHeader
        eyebrow="DEMONSTRAÇÃO"
        title="Apresentação"
        description="Entre como administrador ou responsável para operar os perfis fictícios. A troca de visão não muda as permissões da sua conta."
      />
    );
  if (query.error)
    return (
      <Alert variant="destructive">
        <AlertDescription>{query.error.message}</AlertDescription>
      </Alert>
    );
  if (params.get("aba") === "historico")
    return <Navigate to="/demonstracao?aba=processos" replace />;
  if (!s) return <p role="status">Carregando cenário demonstrativo…</p>;
  const studentMode = s.persona === "student",
    person = s.people.find((p) => p.id === s.studentId) || s.people[0];
  const names = s.people.map((p) => [p.id, p.name] as [string, string]);
  const available = s.people.filter(
    (p) =>
      (filter === "Todos" || p.course_or_department === filter) &&
      (type === "Todos" || p.relationship_type === type) &&
      (!period || String(p.academic_period) === period),
  );
  const activeNotices = s.notices.filter(
    (n) => n.published && n.from <= s.date && n.until >= s.date,
  );
  const tv = activeNotices.filter((n) => n.tv && n.audience === "all");
  const busy = mutation.isPending;
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="APRESENTAÇÃO INTERATIVA"
        title={
          tab === "tv"
            ? "TV do campus · Demonstração"
            : "Laboratório de demonstração"
        }
        description="Dados fictícios persistidos no banco · sem envio externo · cenário individual do operador."
      />
      <Alert>
        <AlertDescription>
          Visão ativa:{" "}
          <strong>
            {studentMode
              ? `Aluno · ${person?.name || "nenhuma pessoa"}`
              : "Equipe demonstrativa"}
          </strong>
          . Data simulada: {s.date}. Os cadastros originais e o relógio da
          máquina permanecem preservados.
        </AlertDescription>
      </Alert>
      {mutation.error && (
        <Alert variant="destructive">
          <AlertDescription>{mutation.error.message}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap items-end gap-3">
        {studentMode ? (
          <Button
            onClick={() => send("persona", { persona: "team" })}
            disabled={busy}
          >
            Voltar à equipe
          </Button>
        ) : (
          <>
            <label className="grid gap-1 text-sm">
              Data da demonstração
              <Input
                aria-label="Data da demonstração"
                type="date"
                value={s.date}
                disabled={busy}
                onChange={(e) => {
                  if (e.target.value) send("date", { date: e.target.value });
                }}
              />
            </label>
            <label className="grid gap-1 text-sm">
              Pessoa demonstrativa
              <select
                aria-label="Pessoa demonstrativa"
                className="h-10 max-w-full rounded border bg-background px-2"
                value={student || s.people[0]?.id || ""}
                onChange={(e) => setStudent(e.target.value)}
              >
                {names.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <Button
              variant="outline"
              disabled={busy || !s.people.length}
              onClick={() =>
                send("persona", {
                  persona: "student",
                  studentId: student || s.people[0]?.id,
                })
              }
            >
              Abrir visão do aluno
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setReset(true)}
            >
              Restaurar cenário
            </Button>
          </>
        )}
      </div>
      {!s.people.length && (
        <Alert>
          <AlertDescription>
            Execute o seed demonstrativo e restaure este cenário para carregar
            as pessoas fictícias.
          </AlertDescription>
        </Alert>
      )}
      {!studentMode && (
        <nav
          aria-label="Roteiro da apresentação"
          className="flex flex-wrap gap-2"
        >
          {[
            ["campanhas", "Campanhas e cartões"],
            ["rotinas", "Recorrências"],
            ["processos", "Processos"],
            ["atendimento", "Atendimento e canal"],
            ["egressos", "Jornada e egressos"],
            ["participacao", "Divulgação e feedback"],
            ["tv", "TV do campus"],
          ].map(([id, label]) => (
            <Button
              key={id}
              asChild
              variant={tab === id ? "default" : "outline"}
              size="sm"
            >
              <Link to={"/demonstracao?aba=" + id}>{label}</Link>
            </Button>
          ))}
        </nav>
      )}
      <fieldset
        disabled={busy}
        className="min-w-0 space-y-6 disabled:opacity-70"
      >
        {studentMode ? (
          <>
            <Box title="Minha ficha demonstrativa">
              <p>
                {person?.name} · {person?.journey_stage}
              </p>
              <p>
                Contato pessoal: {person?.personal_email || "Não informado"}
              </p>
              <ul className="space-y-1">
                {person?.links.map((l, i) => (
                  <li key={i}>
                    {l.stage} · {l.course} · {l.current ? "Atual" : "Histórico"}
                  </li>
                ))}
              </ul>
            </Box>
            <Box title="Orientações da comunidade">
              {s.articles.map((a) => (
                <details key={a.id} className="rounded border p-3">
                  <summary className="cursor-pointer font-medium">
                    {a.title}
                  </summary>
                  <p className="mt-3 whitespace-pre-wrap">{a.body}</p>
                </details>
              ))}
            </Box>
            <Box title="Comunicados para mim">
              {activeNotices.length ? (
                activeNotices.map((n) => (
                  <article key={n.id} className="rounded border p-3">
                    <h3 className="font-semibold">{n.title}</h3>
                    <p>{n.body}</p>
                    <p className="text-xs text-muted-foreground">
                      Válido até {n.until} · demonstração
                    </p>
                  </article>
                ))
              ) : (
                <p>Nenhum comunicado para este público.</p>
              )}
            </Box>
            <Box title="Registrar dúvida">
              <form
                className="grid gap-3"
                onSubmit={(e) => send("ticket.create", formValues(e))}
              >
                <Field name="title" label="Assunto da dúvida" />
                <Text name="body" label="Sua dúvida" />
                <Button type="submit">Registrar dúvida demonstrativa</Button>
              </form>
            </Box>
            <Box title="Meus atendimentos">
              {s.tickets.length ? (
                s.tickets.map((t) => (
                  <article key={t.id} className="rounded border p-3">
                    <h3 className="font-semibold">{t.title}</h3>
                    <p>{t.body}</p>
                    <p>
                      {status[t.status]} · {t.owner}
                    </p>
                    {t.answer && (
                      <p className="mt-2 border-l-2 pl-3">
                        Resposta: {t.answer}
                      </p>
                    )}
                    <p className="break-all text-xs text-muted-foreground">
                      Protocolo: {t.id}
                    </p>
                  </article>
                ))
              ) : (
                <p>Nenhum atendimento registrado.</p>
              )}
            </Box>
            <Box title="Minhas pesquisas de acompanhamento">
              {s.surveys.length ? (
                s.surveys.map((r) => (
                  <article key={r.id} className="space-y-3 rounded border p-3">
                    <p>
                      {status[r.status]} · válido até {r.expires}
                    </p>
                    {r.status === "invited" && r.expires >= s.date ? (
                      <form
                        className="grid gap-3"
                        onSubmit={(e) =>
                          send("survey.respond", { ...formValues(e), id: r.id })
                        }
                      >
                        <Pick
                          name="employment"
                          label="Situação profissional"
                          options={[
                            "Empregado",
                            "Empreendendo",
                            "Estudando",
                            "Em busca de oportunidade",
                          ].map((v) => [v, v])}
                        />
                        <Text
                          name="comment"
                          label="Como está sua trajetória?"
                        />
                        <Button type="submit">
                          Responder pesquisa fictícia
                        </Button>
                      </form>
                    ) : (
                      <p>
                        {r.employment || "Convite indisponível."} {r.comment}
                      </p>
                    )}
                  </article>
                ))
              ) : (
                <p>Você ainda não recebeu convite.</p>
              )}
            </Box>
            <Box title="Pedir divulgação">
              <form
                className="grid gap-3"
                onSubmit={(e) => send("request.create", formValues(e))}
              >
                <Field name="title" label="Título da divulgação" />
                <Text name="body" label="Conteúdo solicitado" />
                <Field name="reason" label="Motivo e público de interesse" />
                <Button type="submit">Enviar pedido para revisão</Button>
              </form>
              {s.requests.map((r) => (
                <article key={r.id} className="rounded border p-3">
                  <h3>{r.title}</h3>
                  <p>
                    {status[r.status] || r.status} ·{" "}
                    {r.answer || "Aguardando avaliação."}
                  </p>
                </article>
              ))}
            </Box>
            <Box title="Feedback sobre ações e eventos">
              <form
                className="grid gap-3"
                onSubmit={(e) => {
                  const b = formValues(e);
                  send("feedback.create", {
                    ...b,
                    anonymous: b.anonymous === "on",
                  });
                }}
              >
                <Field name="subject" label="Ação ou evento" />
                <Text name="body" label="Seu feedback" />
                <label className="flex items-center gap-2">
                  <input name="anonymous" type="checkbox" />
                  Apresentar como anônimo
                </label>
                <p className="text-xs text-muted-foreground">
                  Na simulação, a mensagem anônima não grava a pessoa
                  selecionada. A conta do operador continua sendo responsável
                  pelo cenário técnico.
                </p>
                <Button type="submit">Registrar feedback demonstrativo</Button>
              </form>
            </Box>
          </>
        ) : (
          <>
            {tab === "campanhas" && (
              <>
                <div className="grid gap-5 lg:grid-cols-2">
                  <Box title="Modelo visual reutilizável">
                    <form
                      className="grid gap-3"
                      key={s.template.title}
                      onSubmit={(e) => send("template", formValues(e))}
                    >
                      <Field
                        name="title"
                        label="Título do cartão"
                        value={s.template.title}
                      />
                      <Field
                        name="occasion"
                        label="Ocasião"
                        value={s.template.occasion}
                      />
                      <Text
                        name="body"
                        label="Mensagem com {{primeiro_nome}}"
                        value={s.template.body}
                      />
                      <Field
                        name="signature"
                        label="Assinatura"
                        value={s.template.signature}
                      />
                      <Field
                        name="color"
                        label="Cor institucional"
                        type="color"
                        value={s.template.color}
                      />
                      <Button type="submit">Salvar modelo do cenário</Button>
                    </form>
                  </Box>
                  <Preview template={s.template} person={s.people[0]} />
                </div>
                <Box title="Revisar público e criar campanha">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="grid gap-1">
                      Curso
                      <select
                        aria-label="Filtrar curso demonstrativo"
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                        className="h-10 min-w-0 rounded border bg-background"
                      >
                        {[
                          "Todos",
                          ...new Set(
                            s.people.map((p) => p.course_or_department),
                          ),
                        ].map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </label>
                    <label className="grid gap-1">
                      Vínculo
                      <select
                        aria-label="Filtrar vínculo demonstrativo"
                        value={type}
                        onChange={(e) => setType(e.target.value)}
                        className="h-10 rounded border bg-background"
                      >
                        {["Todos", "Discente", "Docente", "Servidor"].map(
                          (c) => (
                            <option key={c}>{c}</option>
                          ),
                        )}
                      </select>
                    </label>
                    <label className="grid gap-1">
                      Período
                      <Input
                        aria-label="Filtrar período demonstrativo"
                        type="number"
                        min="1"
                        max="20"
                        value={period}
                        onChange={(e) => setPeriod(e.target.value)}
                      />
                    </label>
                  </div>
                  <p>
                    {available.length} pessoa(s) na prévia; {selected.length}{" "}
                    selecionada(s). Pessoas sem consentimento ficam excluídas.
                  </p>
                  <Button
                    variant="outline"
                    onClick={() =>
                      setSelected(
                        available
                          .filter((p) => p.communication_consent)
                          .map((p) => p.id),
                      )
                    }
                  >
                    Selecionar elegíveis da prévia
                  </Button>
                  <div className="grid max-h-80 gap-2 overflow-y-auto sm:grid-cols-2">
                    {available.map((p) => (
                      <label
                        key={p.id}
                        className="flex items-start gap-2 rounded border p-3"
                      >
                        <Checkbox
                          aria-label={`Selecionar ${p.name}`}
                          checked={selected.includes(p.id)}
                          disabled={!p.communication_consent}
                          onCheckedChange={(checked) =>
                            setSelected((old) =>
                              checked
                                ? [...old, p.id]
                                : old.filter((id) => id !== p.id),
                            )
                          }
                        />
                        <span>
                          {p.name}
                          <span className="block text-xs text-muted-foreground">
                            {p.course_or_department} ·{" "}
                            {p.communication_consent
                              ? "Contato autorizado"
                              : "Sem consentimento"}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                  <form
                    className="grid gap-3"
                    onSubmit={(e) =>
                      send("campaign.create", {
                        ...formValues(e),
                        recipientIds: selected,
                      })
                    }
                  >
                    <Field
                      name="title"
                      label="Nome da campanha demonstrativa"
                    />
                    <Button type="submit" disabled={!selected.length}>
                      Criar rascunho simulado
                    </Button>
                  </form>
                  <Link
                    className="text-sm text-primary underline"
                    to="/campanhas"
                  >
                    Abrir módulo institucional de Campanhas
                  </Link>
                </Box>
                <Box title="Campanhas do cenário">
                  {!s.campaigns.length && (
                    <p>
                      Crie um rascunho ou gere as ocorrências em Recorrências.
                    </p>
                  )}
                  {s.campaigns.map((c) => (
                    <article
                      key={c.id}
                      className="space-y-3 rounded-lg border p-4"
                    >
                      <h3 className="font-semibold">{c.title}</h3>
                      <p>
                        {status[c.status]} · {c.recipientIds.length}{" "}
                        destinatário(s) · {c.date}
                      </p>
                      <details>
                        <summary className="cursor-pointer">
                          Ver cartão aprovado e público
                        </summary>
                        <div className="mt-3 max-w-lg">
                          <Preview
                            template={c.card}
                            person={s.people.find(
                              (p) => p.id === c.recipientIds[0],
                            )}
                          />
                        </div>
                        <ul className="mt-3 text-sm">
                          {c.recipientIds.map((id) => (
                            <li key={id}>
                              {s.people.find((p) => p.id === id)?.name}
                            </li>
                          ))}
                        </ul>
                      </details>
                      <div className="flex flex-wrap gap-2">
                        {c.status === "draft" && role === "admin" && (
                          <Button
                            onClick={() =>
                              send("campaign.approve", { id: c.id })
                            }
                          >
                            Aprovar {c.title}
                          </Button>
                        )}
                        {c.status !== "draft" && (
                          <Button
                            onClick={() => send("campaign.send", { id: c.id })}
                          >
                            Simular envio de {c.title}
                          </Button>
                        )}
                      </div>
                      {s.messages
                        .filter((m) => m.campaignId === c.id)
                        .map((m) => (
                          <div
                            key={m.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded bg-muted p-3 text-sm"
                          >
                            <span>
                              {m.name} · {status[m.status]} · tentativa{" "}
                              {m.attempts}
                              <span className="block text-xs">
                                {m.destination} · {m.reason}
                              </span>
                            </span>
                            {m.status === "failed" && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  send("message.retry", { id: m.id })
                                }
                              >
                                Tentar novamente para {m.name}
                              </Button>
                            )}
                          </div>
                        ))}
                    </article>
                  ))}
                </Box>
              </>
            )}
            {tab === "rotinas" && (
              <Box title="Programação por datas">
                <p>
                  Altere a data acima para apresentar aniversários e tempo de
                  casa. Ocorrências começam como rascunhos e exigem aprovação.
                  29 de fevereiro é demonstrado em 28 de fevereiro nos anos não
                  bissextos.
                </p>
                {s.rules.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center gap-3 rounded border p-3"
                  >
                    <label className="flex items-center gap-2">
                      <Checkbox
                        checked={r.enabled}
                        onCheckedChange={(enabled) =>
                          send("rule", { id: r.id, enabled })
                        }
                      />
                      {r.name}
                    </label>
                    {r.id === "celebration" && (
                      <label className="grid gap-1 text-sm">
                        Data comemorativa
                        <Input
                          aria-label="Data comemorativa"
                          type="date"
                          value={r.date}
                          onChange={(e) => {
                            if (e.target.value)
                              send("rule", {
                                id: r.id,
                                enabled: r.enabled,
                                date: e.target.value,
                              });
                          }}
                        />
                      </label>
                    )}
                  </div>
                ))}
                <Button onClick={() => send("generate")}>
                  Gerar ocorrências da data simulada
                </Button>
                <p>
                  {s.campaigns.length} campanha(s) no cenário. Repetir a geração
                  mantém uma ocorrência por pessoa, regra e data.
                </p>
                <Link
                  to="/demonstracao?aba=campanhas"
                  className="text-primary underline"
                >
                  Revisar cartões e aprovar campanhas
                </Link>
                <ul className="grid gap-2 text-sm sm:grid-cols-2">
                  {s.people.map((p) => (
                    <li key={p.id} className="rounded border p-2">
                      {p.name} · nascimento {p.birth_date || "Não informado"} ·
                      ingresso {p.joined_at || "Não informado"}
                    </li>
                  ))}
                </ul>
              </Box>
            )}
            {tab === "processos" && (
              <>
                <Box title="Processos demonstrativos">
                  {s.tasks.map((t) => (
                    <article
                      key={t.id}
                      className="space-y-3 rounded border p-4"
                    >
                      <h3 className="font-semibold">{t.title}</h3>
                      <p>
                        {status[t.status]} · {t.owner_label} · prazo{" "}
                        {t.due_date}
                      </p>
                      <form
                        className="grid gap-3 sm:grid-cols-2"
                        onSubmit={(e) =>
                          send("task.update", { ...formValues(e), id: t.id })
                        }
                      >
                        <Pick
                          name="status"
                          label={`Etapa de ${t.title}`}
                          value={t.status}
                          options={["todo", "in_progress", "completed"].map(
                            (v) => [v, status[v] || v],
                          )}
                        />
                        <Field
                          name="owner"
                          label={`Responsável por ${t.title}`}
                          value={t.owner_label}
                        />
                        <Field
                          name="reason"
                          label={`Motivo da alteração em ${t.title}`}
                        />
                        <Button type="submit">
                          Registrar mudança no processo
                        </Button>
                      </form>
                      <ol className="space-y-2 border-l-2 pl-4">
                        {t.history.map((h, i) => (
                          <li key={i} className="text-sm">
                            <strong>{h.actor}</strong> ·{" "}
                            {new Date(h.at).toLocaleString("pt-BR")}
                            <p>{h.text}</p>
                          </li>
                        ))}
                      </ol>
                    </article>
                  ))}
                </Box>
              </>
            )}
            {tab === "atendimento" && (
              <>
                <Box title="Fila de dúvidas demonstrativas">
                  {!s.tickets.length && (
                    <p>Abra a visão do aluno para registrar uma dúvida.</p>
                  )}
                  {s.tickets.map((t) => (
                    <article
                      key={t.id}
                      className="space-y-3 rounded border p-4"
                    >
                      <h3 className="font-semibold">
                        {t.title} ·{" "}
                        {s.people.find((p) => p.id === t.personId)?.name}
                      </h3>
                      <p>{t.body}</p>
                      <p>{status[t.status]}</p>
                      <form
                        className="grid gap-3"
                        onSubmit={(e) =>
                          send("ticket.reply", { ...formValues(e), id: t.id })
                        }
                      >
                        <Field
                          name="owner"
                          label={`Responsável pelo atendimento ${t.title}`}
                          value={t.owner}
                        />
                        <Text
                          name="answer"
                          label={`Resposta para ${t.title}`}
                          value={t.answer}
                        />
                        <Button type="submit">Responder e concluir</Button>
                      </form>
                    </article>
                  ))}
                </Box>
                <Box title="Orientações editáveis">
                  {s.articles.map((a) => (
                    <form
                      key={a.id}
                      className="grid gap-3 rounded border p-4"
                      onSubmit={(e) => {
                        const b = formValues(e);
                        send("article.save", {
                          ...b,
                          id: a.id,
                          published: b.published === "on",
                        });
                      }}
                    >
                      <Field
                        name="title"
                        label={`Título da orientação ${a.id}`}
                        value={a.title}
                      />
                      <Text
                        name="body"
                        label={`Conteúdo da orientação ${a.id}`}
                        value={a.body}
                      />
                      <label className="flex gap-2">
                        <input
                          type="checkbox"
                          name="published"
                          defaultChecked={a.published}
                        />
                        Publicada para o aluno
                      </label>
                      <Button type="submit">Salvar orientação</Button>
                    </form>
                  ))}
                  <form
                    className="grid gap-3"
                    onSubmit={(e) =>
                      send("article.save", {
                        ...formValues(e),
                        published: true,
                      })
                    }
                  >
                    <Field name="title" label="Título da nova orientação" />
                    <Text name="body" label="Conteúdo da nova orientação" />
                    <Button type="submit">
                      Publicar nova orientação fictícia
                    </Button>
                  </form>
                </Box>
                <Box title="Publicar comunicado direcionado">
                  <form
                    className="grid gap-3"
                    onSubmit={(e) => {
                      const b = formValues(e);
                      send("notice.create", { ...b, tv: b.tv === "on" });
                    }}
                  >
                    <Field name="title" label="Título do comunicado" />
                    <Text name="body" label="Texto do comunicado" />
                    <Pick
                      name="audience"
                      label="Público do comunicado"
                      options={[
                        ["all", "Toda a comunidade"],
                        ["Discente", "Discentes"],
                        ["Docente", "Docentes"],
                        ["Servidor", "Servidores"],
                      ]}
                    />
                    <Field
                      name="until"
                      label="Válido até"
                      type="date"
                      value={s.date}
                    />
                    <label className="flex gap-2">
                      <input name="tv" type="checkbox" />
                      Permitir exibição pública na TV (somente público geral)
                    </label>
                    <Button type="submit" disabled={role !== "admin"}>
                      Publicar comunicado demonstrativo
                    </Button>
                  </form>
                  {activeNotices.map((n) => (
                    <p key={n.id}>
                      {n.title} · {n.audience} · até {n.until}
                    </p>
                  ))}
                </Box>
              </>
            )}
            {tab === "egressos" && (
              <>
                <Box title="Trajetória com múltiplos vínculos">
                  {s.people.map((p) => (
                    <article
                      key={p.id}
                      className="space-y-3 rounded border p-4"
                    >
                      <h3 className="font-semibold">
                        {p.name} · {p.journey_stage}
                      </h3>
                      <p className="text-sm">
                        {p.institutional_email} ·{" "}
                        {p.personal_email || "Sem contato pessoal"}
                      </p>
                      <ul className="text-sm">
                        {p.links.map((l, i) => (
                          <li key={i}>
                            {l.stage} · {l.course} ·{" "}
                            {l.current ? "Atual" : "Histórico"}
                          </li>
                        ))}
                      </ul>
                      <JourneyForm person={p} date={s.date} send={send} />
                      {p.journey_stage === "Egresso" && (
                        <Button
                          variant="outline"
                          onClick={() => send("survey.invite", { id: p.id })}
                        >
                          Simular convite de pesquisa para {p.name}
                        </Button>
                      )}
                      {p.responses.map((r, i) => (
                        <p key={i} className="rounded bg-muted p-3">
                          Resposta preservada: {r.employment} · {r.date}
                        </p>
                      ))}
                    </article>
                  ))}
                </Box>
                <Box title="Convites e respostas">
                  {s.surveys.length ? (
                    s.surveys.map((r) => (
                      <p key={r.id}>
                        {s.people.find((p) => p.id === r.personId)?.name} ·{" "}
                        {status[r.status]} ·{" "}
                        {r.employment || "Aguardando resposta"} · validade{" "}
                        {r.expires}
                      </p>
                    ))
                  ) : (
                    <p>
                      Convide um egresso e abra sua visão de aluno para
                      responder.
                    </p>
                  )}
                </Box>
              </>
            )}
            {tab === "participacao" && (
              <>
                <Box title="Solicitações de divulgação">
                  {!s.requests.length && (
                    <p>
                      Abra a visão do aluno e registre um pedido de divulgação.
                    </p>
                  )}
                  {s.requests.map((r) => (
                    <article
                      key={r.id}
                      className="space-y-3 rounded border p-4"
                    >
                      <h3 className="font-semibold">{r.title}</h3>
                      <p>{r.body}</p>
                      <p>Justificativa: {r.reason}</p>
                      <p>
                        {status[r.status]} · {r.answer}
                      </p>
                      {r.status === "pending" && (
                        <form
                          className="grid gap-3"
                          onSubmit={(e) =>
                            send("request.review", {
                              ...formValues(e),
                              id: r.id,
                            })
                          }
                        >
                          <Pick
                            name="status"
                            label={`Decisão sobre ${r.title}`}
                            options={[
                              ["approved", "Aprovar divulgação"],
                              ["rejected", "Recusar com justificativa"],
                            ]}
                          />
                          <Text
                            name="answer"
                            label={`Justificativa para ${r.title}`}
                          />
                          <Button type="submit">Registrar decisão</Button>
                        </form>
                      )}
                    </article>
                  ))}
                </Box>
                <Box title="Feedback recebido">
                  {s.feedback.length ? (
                    s.feedback.map((f) => (
                      <article key={f.id} className="rounded border p-3">
                        <h3 className="font-semibold">{f.subject}</h3>
                        <p>{f.body}</p>
                        <p className="text-sm text-muted-foreground">
                          {f.author} · {f.date}
                        </p>
                      </article>
                    ))
                  ) : (
                    <p>Registre um feedback na visão do aluno.</p>
                  )}
                </Box>
              </>
            )}
            {tab === "tv" && (
              <Box title="Exibição pública simulada">
                <p>
                  Somente avisos válidos, de público geral e autorizados para TV
                  entram nesta rotação.
                </p>
                {tv.length ? (
                  <div
                    aria-live="polite"
                    className="min-h-64 rounded-xl bg-primary p-6 text-primary-foreground sm:p-12"
                  >
                    <p className="text-xs uppercase tracking-widest">
                      UPE Conecta · TV demonstrativa
                    </p>
                    <h2 className="mt-6 break-words text-3xl font-semibold">
                      {tv[rotation % tv.length]!.title}
                    </h2>
                    <p className="mt-6 whitespace-pre-wrap text-lg">
                      {tv[rotation % tv.length]!.body}
                    </p>
                    <p className="mt-8 text-sm">
                      {(rotation % tv.length) + 1} / {tv.length} · até{" "}
                      {tv[rotation % tv.length]!.until}
                    </p>
                  </div>
                ) : (
                  <p>Nenhum aviso público autorizado e válido.</p>
                )}
                <div className="flex gap-3">
                  <Button
                    variant="outline"
                    onClick={() => setRotation((v) => v + 1)}
                  >
                    Próximo aviso
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() =>
                      void document.documentElement.requestFullscreen?.()
                    }
                  >
                    Tela cheia
                  </Button>
                </div>
              </Box>
            )}
          </>
        )}
      </fieldset>
      <Dialog open={reset} onOpenChange={setReset}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Restaurar apresentação?</DialogTitle>
            <DialogDescription>
              Isso apaga apenas as campanhas, mensagens, dúvidas, respostas e
              ações simuladas deste operador e recarrega os dados demonstrativos
              do seed. Cadastros da base e senhas não serão alterados.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReset(false)}>
              Manter cenário
            </Button>
            <Button
              onClick={() => {
                mutation.mutate(
                  { action: "reset", body: { confirm: "RESTAURAR" } },
                  {
                    onSuccess: () => {
                      setReset(false);
                      setSelected([]);
                      setStudent("");
                    },
                  },
                );
              }}
              disabled={busy}
            >
              Confirmar restauração
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
