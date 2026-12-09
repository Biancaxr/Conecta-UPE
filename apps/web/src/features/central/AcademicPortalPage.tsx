import { useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiJson } from "@/lib/api";
import { useInstitution } from "@/features/institution/context";
import { useSession } from "@/features/auth/session";
import { PageHeader } from "@/components/app/PageHeader";
import { Textarea } from "@/components/ui/textarea";
import { Panel, SelectField, TextField, WrapButton as Button } from "./ui";
interface Article {
  id: string;
  title: string;
  body: string;
  category: string;
  sector: string;
  official_url: string;
  status: string;
}
interface Slot {
  id: string;
  service: string;
  sector: string;
  starts_at: string;
  capacity: number;
  booked: number;
  published: boolean;
}
interface Poll {
  id: string;
  title: string;
  question: string;
  options: string[];
  status: string;
}
interface Thermo {
  key: string;
  subject: string;
  category: string;
  volume: number;
  previous: number;
  change: number | null;
  queueUrl: string;
}
const initial = {
  title: "",
  body: "",
  category: "",
  sector: "",
  officialUrl: "",
  status: "draft",
};
export default function AcademicPortalPage() {
  const { unitId } = useInstitution(),
    session = useSession(),
    client = useQueryClient(),
    navigate = useNavigate();
  const [search, setSearch] = useSearchParams(),
    tab = search.get("aba") || "termometro";
  const edit =
    session.data?.mode === "authenticated" &&
    ["admin", "manager"].includes(session.data.user.role);
  const [days, setDays] = useState("30"),
    [category, setCategory] = useState(""),
    [error, setError] = useState(""),
    [info, setInfo] = useState(""),
    [busy, setBusy] = useState(false);
  const [articleId, setArticleId] = useState(""),
    [article, setArticle] = useState(initial),
    [reviewed, setReviewed] = useState(false);
  const [slot, setSlot] = useState({
    service: "",
    sector: "",
    startsAt: "",
    endsAt: "",
    capacity: "1",
    published: true,
  });
  const [poll, setPoll] = useState({
    title: "",
    question: "",
    options: "Sim\nNão",
    eventId: "",
    ticketId: "",
    published: true,
  });
  const [pollId, setPollId] = useState(""),
    [heard, setHeard] = useState(""),
    [done, setDone] = useState(""),
    [individual, setIndividual] = useState(false);
  const [bookingSlot, setBookingSlot] = useState("");
  const enabled = session.data?.mode === "authenticated";
  useEffect(() => {
    setArticleId("");
    setArticle(initial);
    setReviewed(false);
    setPollId("");
    setBookingSlot("");
    setIndividual(false);
  }, [unitId]);
  const events = useQuery({
    queryKey: ["portal-event-options"],
    queryFn: () =>
      apiJson<{ items: { id: string; title: string }[] }>(
        "/v1/calendar-events",
      ),
    enabled: enabled && tab === "escuta",
  });
  const tickets = useQuery({
    queryKey: ["portal-ticket-options", unitId],
    queryFn: () =>
      apiJson<{ items: { id: string; protocol: string; title: string }[] }>(
        "/v1/central/tickets?unitId=" + unitId,
      ),
    enabled: enabled && tab === "escuta",
  });
  const thermo = useQuery({
    queryKey: ["portal-thermo", unitId, days, category],
    queryFn: () =>
      apiJson<{ items: Thermo[] }>(
        "/v1/central/thermometer?" +
          new URLSearchParams({ unitId, days, category }),
      ),
    enabled: enabled && tab === "termometro",
  });
  const articles = useQuery({
    queryKey: ["portal-articles", unitId],
    queryFn: () =>
      apiJson<{ items: Article[] }>("/v1/central/articles?unitId=" + unitId),
    enabled: enabled && tab === "guia",
  });
  const slots = useQuery({
    queryKey: ["portal-slots", unitId],
    queryFn: () =>
      apiJson<{ items: Slot[] }>("/v1/central/slots?unitId=" + unitId),
    enabled: enabled && tab === "plantoes",
  });
  const polls = useQuery({
    queryKey: ["portal-polls", unitId],
    queryFn: () =>
      apiJson<{ items: Poll[] }>("/v1/central/polls?unitId=" + unitId),
    enabled: enabled && tab === "escuta",
  });
  const results = useQuery({
    queryKey: ["portal-results", pollId, unitId],
    queryFn: () =>
      apiJson<{ poll: Poll; items: { choice: number; total: number }[] }>(
        "/v1/central/polls/" + pollId + "/results",
      ),
    enabled: enabled && !!pollId && tab === "escuta",
  });
  const responses = useQuery({
    queryKey: ["portal-responses", pollId, unitId],
    queryFn: () =>
      apiJson<{ items: { choice: number; comment: string }[] }>(
        "/v1/central/polls/" + pollId + "/responses",
      ),
    enabled: enabled && !!pollId && individual && tab === "escuta",
  });
  const bookings = useQuery({
    queryKey: ["portal-bookings", bookingSlot, unitId],
    queryFn: () =>
      apiJson<{
        items: {
          id: string;
          name: string;
          email: string;
          status: string;
          ticket_id: string | null;
        }[];
      }>("/v1/central/slots/" + bookingSlot + "/bookings"),
    enabled: enabled && edit && !!bookingSlot && tab === "plantoes",
  });
  async function act(path: string, body: unknown, method = "POST") {
    setBusy(true);
    setError("");
    setInfo("");
    try {
      const result = await apiJson<{ id?: string; url?: string }>(path, {
        method,
        body,
      });
      await client.invalidateQueries({
        predicate: (q) => String(q.queryKey[0]).startsWith("portal-"),
      });
      setInfo("Alteração salva.");
      return result;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }
  const err =
    error ||
    thermo.error?.message ||
    articles.error?.message ||
    slots.error?.message ||
    polls.error?.message ||
    results.error?.message ||
    bookings.error?.message;
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="RELACIONAMENTO ACADÊMICO"
        title="Orientação e escuta"
        description="Identifique dúvidas recorrentes, publique orientações e acompanhe a comunidade por unidade."
      />
      <nav aria-label="Orientação e escuta" className="flex flex-wrap gap-2">
        {[
          ["termometro", "Termômetro"],
          ["guia", "Guia e FAQ"],
          ["plantoes", "Plantões"],
          ["escuta", "Escuta acadêmica"],
        ].map(([key, label]) => (
          <Button
            key={key}
            variant={tab === key ? "default" : "outline"}
            onClick={() => {
              setSearch({ aba: key! });
              setInfo("");
              setError("");
            }}
          >
            {label}
          </Button>
        ))}
        <Button asChild variant="outline">
          <a href="/central/" target="_blank" rel="noreferrer">
            Abrir portal público
          </a>
        </Button>
      </nav>
      {err && (
        <p role="alert" className="text-destructive">
          {err}
        </p>
      )}
      {info && <p role="status">{info}</p>}
      {!enabled && (
        <p>Entre com uma conta da equipe para consultar estes dados.</p>
      )}
      {enabled && tab === "termometro" && (
        <Panel title="Assuntos mais frequentes">
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Período"
              value={days}
              onChange={setDays}
              options={[7, 30, 90].map((v) => ({
                value: String(v),
                label: `Últimos ${v} dias`,
              }))}
            />
            <TextField
              label="Categoria (opcional)"
              value={category}
              onChange={setCategory}
            />
          </div>
          <p className="text-sm text-muted-foreground">
            Comparação com os {days} dias anteriores equivalentes. Os
            indicadores usam os atendimentos cadastrados na unidade selecionada.
          </p>
          {thermo.isPending ? (
            <p>Consultando indicadores…</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">
                  Volume de dúvidas por assunto
                </caption>
                <thead>
                  <tr className="border-b">
                    <th className="p-3">Assunto</th>
                    <th className="p-3">Atual</th>
                    <th className="p-3">Anterior</th>
                    <th className="p-3">Variação</th>
                    <th className="p-3">Atendimentos</th>
                  </tr>
                </thead>
                <tbody>
                  {thermo.data?.items.map((t) => (
                    <tr key={t.key + "-" + t.category} className="border-b">
                      <td className="p-3"><Link className="text-primary underline" to={t.queueUrl}>{t.subject}</Link></td>
                      <td className="p-3">{t.volume}</td>
                      <td className="p-3">{t.previous}</td>
                      <td className="p-3">
                        {t.change === null
                          ? "Sem base anterior"
                          : `${t.change > 0 ? "+" : ""}${t.change}%`}
                      </td>
                      <td className="p-3">
                        <Link
                          className="text-primary underline"
                          to={t.queueUrl}
                        >
                          Abrir fila
                        </Link>
                        {edit && (
                          <Button
                            className="mt-2"
                            variant="outline"
                            disabled={busy}
                            onClick={async () => {
                              const c = await act("/v1/campaigns", {
                                title: t.subject.slice(0, 100),
                                subject: t.subject.slice(0, 180),
                                body: `Orientações sobre ${t.subject}. Revise e complete o texto com informações oficiais antes de publicar.`,
                                audiences: ["students"],
                                unitIds: [unitId],
                                courses: [],
                                unitId,
                              });
                              if (c?.id) navigate("/avisos?campanha=" + c.id);
                            }}
                          >
                            Criar aviso
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!thermo.data?.items.length && (
                <p className="py-4">Nenhuma dúvida neste período.</p>
              )}
            </div>
          )}
        </Panel>
      )}
      {enabled && tab === "guia" && (
        <>
          <Panel title="Orientações por serviço">
            <Button
              disabled={!edit}
              onClick={() => {
                setArticleId("");
                setArticle(initial);
                setReviewed(false);
              }}
            >
              Nova orientação
            </Button>
            {articles.data?.items.map((a) => (
              <article
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-3 border-b py-3"
              >
                <div>
                  <h3 className="font-semibold">{a.title}</h3>
                  <p className="text-sm">
                    {a.status === "published"
                      ? "Publicado"
                      : a.status === "archived"
                        ? "Arquivado"
                        : "Rascunho"}{" "}
                    · {a.sector || "Setor a revisar"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setArticleId(a.id);
                      setArticle({ ...a, officialUrl: a.official_url });
                      setReviewed(false);
                    }}
                  >
                    Abrir orientação
                  </Button>
                  <Button
                    disabled={!edit || busy}
                    onClick={async () => {
                      const r = await act(
                        "/v1/central/articles/" + a.id + "/campaign",
                        {},
                      );
                      if (r?.url) navigate(r.url);
                    }}
                  >
                    Criar aviso
                  </Button>
                </div>
              </article>
            ))}
          </Panel>
          <Panel title={articleId ? "Revisar orientação" : "Nova orientação"}>
            <fieldset disabled={!edit || busy} className="grid gap-4">
              <TextField
                label="Título do serviço ou pergunta"
                value={article.title}
                onChange={(v) => setArticle({ ...article, title: v })}
              />
              <label className="grid gap-2">
                Orientação
                <Textarea
                  value={article.body}
                  onChange={(e) =>
                    setArticle({ ...article, body: e.target.value })
                  }
                />
              </label>
              <TextField
                label="Categoria"
                value={article.category}
                onChange={(v) => setArticle({ ...article, category: v })}
              />
              <TextField
                label="Setor responsável"
                value={article.sector}
                onChange={(v) => setArticle({ ...article, sector: v })}
              />
              <TextField
                label="Link oficial HTTPS (opcional)"
                value={article.officialUrl}
                onChange={(v) => setArticle({ ...article, officialUrl: v })}
              />
              <SelectField
                label="Situação da orientação"
                value={article.status}
                onChange={(v) => setArticle({ ...article, status: v })}
                options={[
                  { value: "draft", label: "Rascunho" },
                  { value: "published", label: "Publicar" },
                  { value: "archived", label: "Arquivar" },
                ]}
              />
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={reviewed}
                  onChange={(e) => setReviewed(e.target.checked)}
                />
                Revisei a orientação e removi nomes, contatos e outras
                informações pessoais.
              </label>
              <Button
                onClick={async () => {
                  const r = await act(
                    "/v1/central/articles" + (articleId ? "/" + articleId : ""),
                    { ...article, unitId, reviewed },
                    articleId ? "PUT" : "POST",
                  );
                  if (r?.id) setArticleId(r.id);
                }}
              >
                Salvar orientação
              </Button>
            </fieldset>
          </Panel>
        </>
      )}
      {enabled && tab === "plantoes" && (
        <>
          <Panel title="Horários de plantão">
            {slots.data?.items.map((s) => (
              <article key={s.id} className="space-y-2 border-b py-4">
                <h3 className="font-semibold">
                  {s.service} · {s.sector}
                </h3>
                <p>
                  {new Date(s.starts_at).toLocaleString("pt-BR")} · {s.booked}/
                  {s.capacity} reservas · {s.published ? "Público" : "Oculto"}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    disabled={!edit || busy}
                    variant="outline"
                    onClick={() =>
                      void act("/v1/central/slots/" + s.id + "/publication", {
                        published: !s.published,
                      })
                    }
                  >
                    {s.published ? "Ocultar horário" : "Publicar horário"}
                  </Button>
                  <Button
                    disabled={!edit}
                    variant="outline"
                    onClick={() => setBookingSlot(s.id)}
                  >
                    Consultar reservas
                  </Button>
                </div>
              </article>
            ))}
            {bookings.data && bookingSlot && (
              <div>
                <h3 className="font-semibold">
                  Reservas do horário selecionado
                </h3>
                {bookings.data.items.map((b) => (
                  <p key={b.id} className="break-words border-b py-2">
                    {b.name} · {b.email} · {b.status}
                    {b.ticket_id ? " · Vinculada a atendimento" : ""}
                  </p>
                ))}
              </div>
            )}
          </Panel>
          <Panel title="Novo plantão">
            <fieldset
              disabled={!edit || busy}
              className="grid gap-4 sm:grid-cols-2"
            >
              <TextField
                label="Serviço"
                value={slot.service}
                onChange={(v) => setSlot({ ...slot, service: v })}
              />
              <TextField
                label="Setor"
                value={slot.sector}
                onChange={(v) => setSlot({ ...slot, sector: v })}
              />
              <TextField
                type="datetime-local"
                label="Início"
                value={slot.startsAt}
                onChange={(v) => setSlot({ ...slot, startsAt: v })}
              />
              <TextField
                type="datetime-local"
                label="Término"
                value={slot.endsAt}
                onChange={(v) => setSlot({ ...slot, endsAt: v })}
              />
              <TextField
                type="number"
                label="Vagas"
                value={slot.capacity}
                onChange={(v) => setSlot({ ...slot, capacity: v })}
              />
              <Button
                onClick={() => {
                  if (!slot.startsAt || !slot.endsAt) {
                    setError("Preencha o início e o término.");
                    return;
                  }
                  void act("/v1/central/slots", {
                    ...slot,
                    unitId,
                    startsAt: new Date(slot.startsAt).toISOString(),
                    endsAt: new Date(slot.endsAt).toISOString(),
                    capacity: Number(slot.capacity),
                  });
                }}
              >
                Publicar plantão
              </Button>
            </fieldset>
          </Panel>
        </>
      )}
      {enabled && tab === "escuta" && (
        <>
          <Panel title="Enquetes e resultados">
            {polls.data?.items.map((p) => (
              <article
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 border-b py-3"
              >
                <span>
                  {p.title} · {p.status}
                </span>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setPollId(p.id);
                      setIndividual(false);
                    }}
                  >
                    Ver resultados
                  </Button>
                  <Button
                    disabled={!edit || busy}
                    variant="outline"
                    onClick={() =>
                      void act("/v1/central/polls/" + p.id + "/status", {
                        status:
                          p.status === "published" ? "closed" : "published",
                      })
                    }
                  >
                    {p.status === "published" ? "Encerrar" : "Publicar enquete"}
                  </Button>
                </div>
              </article>
            ))}
            {results.data && (
              <div className="space-y-3">
                <h3 className="font-semibold">{results.data.poll.question}</h3>
                {results.data.poll.options.map((label, i) => (
                  <p key={i}>
                    {label}:{" "}
                    {results.data?.items.find((v) => v.choice === i)?.total ||
                      0}
                  </p>
                ))}
                <Button
                  disabled={!edit}
                  variant="outline"
                  onClick={() => setIndividual(!individual)}
                >
                  Respostas individuais autorizadas
                </Button>
                {individual && responses.error && (
                  <p role="alert">{responses.error.message}</p>
                )}
                {individual &&
                  responses.data?.items.map((v, i) => (
                    <p
                      key={i}
                      className="whitespace-pre-wrap break-words border-b p-2"
                    >
                      {results.data?.poll.options[v.choice]} ·{" "}
                      {v.comment || "Sem comentário"}
                    </p>
                  ))}
                <fieldset disabled={!edit || busy} className="grid gap-3">
                  <label className="grid gap-2">
                    O que ouvimos
                    <Textarea
                      value={heard}
                      onChange={(e) => setHeard(e.target.value)}
                    />
                  </label>
                  <label className="grid gap-2">
                    O que foi feito
                    <Textarea
                      value={done}
                      onChange={(e) => setDone(e.target.value)}
                    />
                  </label>
                  <Button
                    onClick={async () => {
                      const r = await act(
                        "/v1/central/polls/" + pollId + "/feedback",
                        { heard, done },
                      );
                      if (r?.url) navigate(r.url);
                    }}
                  >
                    Preparar devolutiva no mural
                  </Button>
                </fieldset>
              </div>
            )}
          </Panel>
          <Panel title="Nova enquete curta">
            <fieldset disabled={!edit || busy} className="grid gap-4">
              <TextField
                label="Título da enquete"
                value={poll.title}
                onChange={(v) => setPoll({ ...poll, title: v })}
              />
              <TextField
                label="Pergunta"
                value={poll.question}
                onChange={(v) => setPoll({ ...poll, question: v })}
              />
              <label className="grid gap-2">
                Opções (uma por linha, de 2 a 6)
                <Textarea
                  value={poll.options}
                  onChange={(e) =>
                    setPoll({ ...poll, options: e.target.value })
                  }
                />
              </label>
              <SelectField
                label="Evento vinculado (opcional)"
                value={poll.eventId}
                onChange={(v) => setPoll({ ...poll, eventId: v })}
                options={[
                  { value: "", label: "Sem evento vinculado" },
                  ...(events.data?.items || []).map((e) => ({
                    value: e.id,
                    label: e.title,
                  })),
                ]}
              />
              <SelectField
                label="Atendimento vinculado (opcional)"
                value={poll.ticketId}
                onChange={(v) => setPoll({ ...poll, ticketId: v })}
                options={[
                  { value: "", label: "Sem atendimento vinculado" },
                  ...(tickets.data?.items || []).map((t) => ({
                    value: t.id,
                    label: t.protocol + " · " + t.title,
                  })),
                ]}
              />
              <p className="text-sm text-muted-foreground">
                Uma enquete vinculada a atendimento aparece apenas no link
                privado desse atendimento. As demais ficam no portal público.
              </p>
              <Button
                onClick={() =>
                  void act("/v1/central/polls", {
                    ...poll,
                    unitId,
                    options: poll.options
                      .split("\n")
                      .map((v) => v.trim())
                      .filter(Boolean),
                  })
                }
              >
                Publicar enquete
              </Button>
            </fieldset>
          </Panel>
        </>
      )}
    </div>
  );
}
