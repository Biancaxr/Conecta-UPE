import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import QRCode from "qrcode";
import { Link, useSearchParams, useNavigate } from "react-router";
import { apiJson } from "@/lib/api";
import { useSession } from "@/features/auth/session";
import { useInstitution } from "@/features/institution/context";
import { useOwners } from "@/features/institution/ui";
import { PageHeader } from "@/components/app/PageHeader";
import { WrapButton as Button } from "./ui";
import { Textarea } from "@/components/ui/textarea";
import {
  Panel,
  SelectField,
  TextField,
  mailLabels,
  type MailStatus,
} from "./ui";
interface Config {
  email: string;
  baseUrl: string;
  unitIds: string[];
  mail?: MailStatus;
  units?: { id: string; name: string }[];
}
interface Ticket {
  id: string;
  protocol: string;
  requester: string;
  reply_email: string;
  title: string;
  category: string;
  message: string;
  status: string;
  assigned_to: string | null;
  owner: string | null;
  course: string;
  answer: string;
}
interface Detail {
  ticket: Ticket;
  messages: { id: string; body: string; author: string; created_at: string }[];
  deliveries: {
    id: string;
    destination: string;
    status: string;
    attempts: number;
    error: string;
  }[];
}
export default function CentralTeamPage() {
  const [params] = useSearchParams(),
    navigate = useNavigate();
  const [topicName, setTopicName] = useState(""),
    [topicId, setTopicId] = useState(params.get("topicId") || "");
  const session = useSession(),
    { unitId, units } = useInstitution(),
    client = useQueryClient();
  const authenticated = session.data?.mode === "authenticated",
    role = session.data?.mode === "authenticated" ? session.data.user.role : "",
    admin = role === "admin",
    edit = role === "admin" || role === "manager";
  const [filter, setFilter] = useState(""),
    [category, setCategory] = useState(params.get("category") || ""),
    [selected, setSelected] = useState(""),
    [owner, setOwner] = useState(""),
    [answer, setAnswer] = useState(""),
    [status, setStatus] = useState("in_progress");
  const [settings, setSettings] = useState<Config>({
      email: "",
      baseUrl: "",
      unitIds: [],
    }),
    [newCategory, setNewCategory] = useState(""),
    [qrUnit, setQrUnit] = useState(""),
    [qr, setQr] = useState(""),
    [message, setMessage] = useState("");
  const categories = useQuery({
    queryKey: ["central-categories"],
    queryFn: () =>
      apiJson<{ items: { id: string; name: string; active: boolean }[] }>(
        "/v1/central/categories",
      ),
    enabled: authenticated,
  });
  const config = useQuery({
    queryKey: ["central-settings"],
    queryFn: () => apiJson<Config>("/v1/central/settings"),
    enabled: admin,
  });
  const publicConfig = useQuery({
    queryKey: ["central-public-config"],
    queryFn: () => apiJson<Config>("/public/central"),
    enabled: authenticated,
  });
  const queue = useQuery({
    queryKey: [
      "central-tickets",
      unitId,
      filter,
      category,
      topicId,
      params.get("days"),
    ],
    queryFn: () =>
      apiJson<{ items: Ticket[]; mail: MailStatus }>(
        "/v1/central/tickets?" +
          new URLSearchParams({
            unitId,
            status: filter,
            category,
            topicId,
            days: params.get("days") || "",
          }),
      ),
    enabled: authenticated,
    refetchInterval: 5000,
  });
  const detail = useQuery({
    queryKey: ["central-ticket", selected, unitId],
    queryFn: () => apiJson<Detail>("/v1/central/tickets/" + selected),
    enabled: authenticated && Boolean(selected),
    refetchInterval: 5000,
  });
  const owners = useOwners();
  useEffect(() => {
    if (config.data) setSettings(config.data);
  }, [config.data]);
  useEffect(() => {
    setSelected("");
    setAnswer("");
    setOwner("");
  }, [unitId]);
  useEffect(() => {
    if (detail.data) {
      setOwner(detail.data.ticket.assigned_to || "");
      setStatus(detail.data.ticket.status);
    }
  }, [selected, detail.data?.ticket.assigned_to, detail.data?.ticket.status]);
  const mutation = useMutation({
    mutationFn: ({
      path,
      body,
      method = "POST",
    }: {
      path: string;
      body: unknown;
      method?: string;
    }) => apiJson(path, { method, body }),
    onSuccess: () => {
      setMessage("Alteração salva.");
      setAnswer("");
      void client.invalidateQueries({ queryKey: ["central-tickets"] });
      void client.invalidateQueries({ queryKey: ["central-ticket"] });
      void client.invalidateQueries({ queryKey: ["central-categories"] });
      void client.invalidateQueries({ queryKey: ["central-settings"] });
      void client.invalidateQueries({ queryKey: ["central-public-config"] });
    },
  });
  const base = publicConfig.data?.baseUrl || window.location.origin;
  const publicUrl =
    base +
    "/central/" +
    (qrUnit ? "?unidade=" + encodeURIComponent(qrUnit) : "");
  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(publicUrl, {
      width: 512,
      margin: 2,
      errorCorrectionLevel: "M",
    }).then((data) => {
      if (!cancelled) setQr(data);
    });
    return () => {
      cancelled = true;
    };
  }, [publicUrl]);
  if (!authenticated)
    return (
      <PageHeader
        eyebrow="ATENDIMENTO"
        title="Central de Dúvidas"
        description="Entre no ambiente para acompanhar a fila. A Central pública está disponível sem login em /central/."
      />
    );
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="ATENDIMENTO À COMUNIDADE"
        title="Central de Dúvidas da equipe"
        description="Dúvidas do formulário público chegam à mesma base de atendimentos do CRM."
      />
      <a
        className="text-primary underline"
        href="/central/"
        target="_blank"
        rel="noreferrer"
      >
        Abrir Central pública sem login
      </a>
      {message && <p role="status">{message}</p>}
      {mutation.error && (
        <p role="alert" className="text-destructive">
          {mutation.error.message}
        </p>
      )}
      {queue.error && <p role="alert">{queue.error.message}</p>}
      <Panel title="Fila de atendimentos">
        <Link to="/orientacao" className="text-primary underline">
          Ver Termômetro de Dúvidas
        </Link>
        {(topicId || params.get("days")) && (
          <Button
            variant="outline"
            onClick={() => {
              setTopicId("");
              navigate("/central-equipe");
            }}
          >
            Limpar filtros do Termômetro
          </Button>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField
            label="Filtrar situação"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "", label: "Todas" },
              { value: "open", label: "Aberto" },
              { value: "in_progress", label: "Em atendimento" },
              { value: "resolved", label: "Respondido" },
            ]}
          />
          <SelectField
            label="Filtrar categoria"
            value={category}
            onChange={setCategory}
            options={[
              { value: "", label: "Todas" },
              ...(categories.data?.items || []).map((c) => ({
                value: c.name,
                label: c.name,
              })),
            ]}
          />
        </div>
        {queue.isPending && <p role="status">Carregando fila…</p>}
        {queue.data?.items.length === 0 && (
          <p>Nenhum atendimento nesta unidade.</p>
        )}
        <div className="grid gap-3">
          {queue.data?.items.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setSelected(t.id);
                setAnswer("");
              }}
              className="rounded-lg border p-4 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary"
            >
              <strong className="break-words">
                {t.protocol} · {t.requester}
              </strong>
              <span className="block">{t.title}</span>
              <span className="text-sm text-muted-foreground">
                {t.category} · {t.status} · {t.owner || "Sem responsável"}
              </span>
            </button>
          ))}
        </div>
      </Panel>
      {selected && (
        <Panel title="Detalhes e resposta">
          {selected && edit && (
            <div className="grid gap-3 rounded border p-4">
              <TextField
                label="Agrupar por assunto"
                value={topicName}
                onChange={setTopicName}
              />
              <Button
                disabled={!topicName || mutation.isPending}
                variant="outline"
                onClick={async () => {
                  try {
                    const topic = await apiJson<{ id: string }>(
                      "/v1/central/topics",
                      { method: "POST", body: { unitId, name: topicName } },
                    );
                    mutation.mutate({
                      path: "/v1/central/tickets/" + selected + "/topic",
                      body: { topicId: topic.id },
                    });
                  } catch (e) {
                    setMessage((e as Error).message);
                  }
                }}
              >
                Associar assunto sem unir atendimentos
              </Button>
              <Button
                variant="outline"
                disabled={!detail.data?.ticket || mutation.isPending}
                onClick={async () => {
                  try {
                    await apiJson(
                      "/v1/central/articles/from-ticket/" + selected,
                      { method: "POST", body: {} },
                    );
                    navigate("/orientacao?aba=guia");
                  } catch (e) {
                    setMessage((e as Error).message);
                  }
                }}
              >
                Transformar resposta em rascunho de FAQ
              </Button>
              <p className="text-sm text-muted-foreground">
                Revise a resposta e remova dados pessoais no Guia antes de
                publicar.
              </p>
            </div>
          )}
          {detail.error ? (
            <p role="alert">{detail.error.message}</p>
          ) : detail.data ? (
            <>
              <p className="font-semibold">
                {detail.data.ticket.protocol} · {detail.data.ticket.requester}
              </p>
              <p className="break-words">
                {detail.data.ticket.reply_email} ·{" "}
                {detail.data.ticket.course || "Curso não informado"}
              </p>
              <dl className="grid gap-3 rounded border p-4 sm:grid-cols-2">
                <div>
                  <dt className="font-semibold">Protocolo</dt>
                  <dd className="break-words">{detail.data.ticket.protocol}</dd>
                </div>
                <div>
                  <dt className="font-semibold">Status atual</dt>
                  <dd>
                    {(
                      {
                        open: "Aberto",
                        in_progress: "Em atendimento",
                        resolved: "Respondido",
                        cancelled: "Cancelado",
                      } as Record<string, string>
                    )[detail.data.ticket.status] || detail.data.ticket.status}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold">Responsável atual</dt>
                  <dd>
                    {detail.data.ticket.owner ||
                      owners.data?.items.find(
                        (o) => o.id === detail.data?.ticket.assigned_to,
                      )?.name ||
                      "Não atribuído"}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold">Pergunta</dt>
                  <dd className="whitespace-pre-wrap break-words">
                    {detail.data.ticket.message || detail.data.ticket.title}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="font-semibold">Resposta atual</dt>
                  <dd className="whitespace-pre-wrap break-words">
                    {detail.data.ticket.answer ||
                      "Aguardando resposta da equipe."}
                  </dd>
                </div>
              </dl>
              {detail.data.messages.map((m) => (
                <article key={m.id} className="rounded bg-muted p-4">
                  <p className="text-sm font-medium">
                    {m.author} ·{" "}
                    {new Date(m.created_at).toLocaleString("pt-BR")}
                  </p>
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                </article>
              ))}
              {edit && (
                <form
                  className="grid gap-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    mutation.mutate({
                      path: `/v1/central/tickets/${selected}/update`,
                      body: { ownerId: owner, status, answer },
                    });
                  }}
                >
                  <SelectField
                    label="Responsável pelo atendimento"
                    value={owner}
                    onChange={setOwner}
                    options={[
                      { value: "", label: "Escolha um responsável" },
                      ...(owners.data?.items || []).map((o) => ({
                        value: o.id,
                        label: o.name,
                      })),
                    ]}
                  />
                  <SelectField
                    label="Situação do atendimento"
                    value={status}
                    onChange={setStatus}
                    options={[
                      { value: "open", label: "Aberto" },
                      { value: "in_progress", label: "Em atendimento" },
                      { value: "resolved", label: "Respondido" },
                    ]}
                  />
                  <label className="grid gap-2 font-medium">
                    Resposta por e-mail
                    <Textarea
                      value={answer}
                      maxLength={3000}
                      onChange={(e) => setAnswer(e.target.value)}
                    />
                  </label>
                  <p className="text-sm text-muted-foreground">
                    Uma resposta preenchida gera uma mensagem individual na fila
                    e aparece no link privado do estudante.
                  </p>
                  <Button type="submit" disabled={mutation.isPending || !owner}>
                    Salvar atendimento e enfileirar resposta
                  </Button>
                </form>
              )}
              <h3 className="font-semibold">
                Resultados de e-mail deste atendimento
              </h3>
              {detail.data.deliveries.map((d) => (
                <div key={d.id} className="rounded border p-3">
                  <p>
                    {d.destination} · {mailLabels[d.status]} · tentativas{" "}
                    {d.attempts}
                  </p>
                  {d.error && <p>{d.error}</p>}
                  {d.status === "transient" && edit && (
                    <Button
                      variant="outline"
                      disabled={mutation.isPending}
                      onClick={() =>
                        mutation.mutate({
                          path: "/v1/mail/" + d.id + "/retry",
                          body: {},
                        })
                      }
                    >
                      Reprocessar falha transitória
                    </Button>
                  )}
                </div>
              ))}
            </>
          ) : (
            <p role="status">Carregando atendimento…</p>
          )}
        </Panel>
      )}
      <Panel title="Compartilhar Central de Dúvidas">
        <SelectField
          label="QR por campus ou unidade"
          value={qrUnit}
          onChange={setQrUnit}
          options={[
            { value: "", label: "Central geral" },
            ...(publicConfig.data?.units || []).map((u) => ({
              value: u.id,
              label: u.name,
            })),
          ]}
        />
        <p className="break-all">{publicUrl}</p>
        {!publicConfig.data?.baseUrl?.startsWith("https://") && (
          <p className="rounded bg-muted p-3 text-sm">
            Prévia local: configure uma URL pública HTTPS estável antes de
            imprimir ou distribuir o QR. Endereços localhost não abrem este
            computador no celular de outra pessoa.
          </p>
        )}
        {qr && (
          <img
            src={qr}
            alt="QR Code para abrir a Central de Dúvidas"
            className="h-56 w-56 max-w-full"
          />
        )}
        <div className="flex flex-wrap gap-3">
          <Button
            variant="outline"
            onClick={() =>
              void navigator.clipboard
                .writeText(publicUrl)
                .then(() => setMessage("Link copiado."))
                .catch(() => setMessage("Copie o endereço visível acima."))
            }
          >
            Copiar link da Central
          </Button>
          {qr && (
            <Button asChild>
              <a href={qr} download="central-duvidas-upe.png">
                Baixar QR em PNG
              </a>
            </Button>
          )}
        </div>
      </Panel>
      {admin && (
        <>
          <Panel title="Configuração institucional">
            <form
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                mutation.mutate({
                  path: "/v1/central/settings",
                  method: "PUT",
                  body: settings,
                });
              }}
            >
              <TextField
                label="E-mail institucional da Central"
                type="email"
                value={settings.email}
                onChange={(email) => setSettings({ ...settings, email })}
              />
              <TextField
                label="URL pública do sistema (HTTPS)"
                value={settings.baseUrl}
                onChange={(baseUrl) => setSettings({ ...settings, baseUrl })}
              />
              <p className="text-sm text-muted-foreground">
                Use o endereço público que será compartilhado com a comunidade.
              </p>
              <fieldset className="space-y-2">
                <legend className="font-medium">
                  Unidades publicadas no formulário e no QR
                </legend>
                {units.map((u) => (
                  <label key={u.id} className="flex gap-2">
                    <input
                      type="checkbox"
                      checked={settings.unitIds.includes(u.id)}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          unitIds: e.target.checked
                            ? [...settings.unitIds, u.id]
                            : settings.unitIds.filter((id) => id !== u.id),
                        })
                      }
                    />
                    {u.name}
                  </label>
                ))}
              </fieldset>
              <Button type="submit" disabled={mutation.isPending}>
                Salvar configuração da Central
              </Button>
            </form>
          </Panel>
          <Panel title="Categorias editáveis">
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                mutation.mutate({
                  path: "/v1/central/categories",
                  body: { name: newCategory },
                });
              }}
            >
              <TextField
                label="Nova categoria"
                value={newCategory}
                onChange={setNewCategory}
                required
              />
              <Button type="submit" disabled={mutation.isPending}>
                Adicionar categoria
              </Button>
            </form>
            {categories.data?.items.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded border p-3"
              >
                <span>
                  {c.name} · {c.active ? "Ativa" : "Inativa"}
                </span>
                <form
                  className="flex min-w-0 flex-wrap items-end gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    mutation.mutate({
                      path: "/v1/central/categories/" + c.id,
                      method: "PUT",
                      body: {
                        name: new FormData(e.currentTarget).get("name"),
                        active: c.active,
                      },
                    });
                  }}
                >
                  <label className="grid min-w-0 gap-1 text-sm">
                    Nome da categoria {c.name}
                    <input
                      name="name"
                      defaultValue={c.name}
                      required
                      maxLength={100}
                      className="min-h-10 min-w-0 max-w-full rounded border bg-background px-2"
                    />
                  </label>
                  <Button
                    type="submit"
                    variant="outline"
                    disabled={mutation.isPending}
                  >
                    Salvar nome
                  </Button>
                </form>
                <Button
                  variant="outline"
                  disabled={mutation.isPending}
                  onClick={() =>
                    mutation.mutate({
                      path: "/v1/central/categories/" + c.id,
                      method: "PUT",
                      body: { name: c.name, active: !c.active },
                    })
                  }
                >
                  {c.active ? "Desativar" : "Ativar"} {c.name}
                </Button>
              </div>
            ))}
          </Panel>
        </>
      )}
    </div>
  );
}
