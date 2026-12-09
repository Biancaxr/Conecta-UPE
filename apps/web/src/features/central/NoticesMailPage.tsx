import { useState, useEffect } from "react";
import PublicationPanel from "./PublicationPanel";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { apiJson } from "@/lib/api";
import { useSession } from "@/features/auth/session";
import { useInstitution } from "@/features/institution/context";
import { WrapButton as Button } from "./ui";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/app/PageHeader";
import {
  Panel,
  TextField,
  SelectField,
  mailLabels,
  type MailStatus,
} from "./ui";
interface Input {
  title: string;
  subject: string;
  body: string;
  audiences: string[];
  unitIds: string[];
  courses: string[];
  minPeriod: string;
  maxPeriod: string;
  scope: string;
  stage: string;
  course: string;
  period: string;
  template: string;
  channel: string;
  unitId: string;
  recipientIds?: string[];
}
interface Preview {
  items: {
    id: string;
    name: string;
    destination: string;
    subject: string;
    body: string;
  }[];
  total: number;
  fingerprint: string;
  stats: {
    matched: number;
    missingEmail: number;
    invalidEmail: number;
    noConsent: number;
    duplicates: number;
  };
}
interface Campaign extends Input {
  id: string;
  status: string;
}
export default function NoticesMailPage() {
  const { unitId, units, courses } = useInstitution(),
    session = useSession(),
    client = useQueryClient();
  const role =
    session.data?.mode === "authenticated" ? session.data.user.role : "";
  const edit = role === "admin" || role === "manager";
  const [input, setInput] = useState<Input>({
    title: "",
    subject: "",
    body: "",
    audiences: ["students"],
    unitIds: [unitId],
    courses: [],
    minPeriod: "",
    maxPeriod: "",
    scope: "Todos",
    stage: "Todas",
    course: "Todos",
    period: "",
    template: "general",
    channel: "E-mail",
    unitId,
  });
  const [id, setId] = useState(""),
    [pool, setPool] = useState<Preview | null>(null),
    [final, setFinal] = useState<Preview | null>(null),
    [selected, setSelected] = useState<string[]>([]),
    [manual, setManual] = useState(false),
    [confirmed, setConfirmed] = useState(false),
    [testEmail, setTestEmail] = useState(""),
    [info, setInfo] = useState("");
  const config = useQuery({
    queryKey: ["mail-status"],
    queryFn: () => apiJson<MailStatus>("/v1/mail/status"),
    enabled: Boolean(role),
  });
  const campaigns = useQuery({
    queryKey: ["mail-campaigns"],
    queryFn: () => apiJson<{ items: Campaign[] }>("/v1/campaigns"),
    enabled: Boolean(role),
    refetchInterval: 5000,
  });
  useEffect(() => {
    const target = new URLSearchParams(window.location.search).get("campanha");
    const c = campaigns.data?.items.find((v) => v.id === target);
    if (c && !id) {
      setId(c.id);
      setInput({
        ...c,
        minPeriod: String(c.minPeriod || ""),
        maxPeriod: String(c.maxPeriod || ""),
      });
    }
  }, [campaigns.data, id]);
  const deliveries = useQuery({
    queryKey: ["mail-deliveries", id],
    queryFn: () =>
      apiJson<{
        items: {
          id: string;
          destination: string;
          status: string;
          attempts: number;
          error: string;
        }[];
      }>("/v1/campaigns/" + id + "/deliveries"),
    enabled: Boolean(id),
    refetchInterval: 3000,
  });
  const approved = useQuery({
    queryKey: ["campaign-approved-recipients", id],
    queryFn: () =>
      apiJson<{
        items: {
          id: string;
          name: string;
          destination: string;
          status: string;
        }[];
      }>("/v1/campaigns/" + id + "/recipients"),
    enabled: Boolean(id),
  });
  const [events, setEvents] = useState<
    { status: string; detail: string; created_at: string }[]
  >([]);
  const mutation = useMutation({
    mutationFn: async ({ action }: { action: string }) => {
      const payload = {
        ...input,
        unitId: input.unitIds[0] || unitId,
        ...(manual ? { recipientIds: selected } : {}),
      };
      if (action === "preview") {
        const p = await apiJson<Preview>("/v1/campaigns/preview", {
          method: "POST",
          body: { ...input, recipientIds: undefined },
        });
        setPool(p);
        setFinal(null);
        setConfirmed(false);
        return;
      }
      if (action === "review") {
        const p = await apiJson<Preview>("/v1/campaigns/preview", {
          method: "POST",
          body: payload,
        });
        setFinal(p);
        setConfirmed(false);
        return;
      }
      if (action === "retry") return;
      let campaignId = id;
      const current = campaigns.data?.items.find((c) => c.id === id);
      if (!campaignId || current?.status === "Rascunho") {
        const c = await apiJson<Campaign>(
          campaignId ? "/v1/campaigns/" + campaignId : "/v1/campaigns",
          { method: campaignId ? "PUT" : "POST", body: payload },
        );
        campaignId = c.id;
        setId(c.id);
      }
      if (action === "send") {
        if (!confirmed || !final)
          throw new Error("Revise e confirme o público final.");
        await apiJson("/v1/campaigns/" + campaignId + "/schedule", {
          method: "POST",
          body: {
            scheduledAt: new Date(Date.now() + 5000).toISOString(),
            audienceFingerprint: final.fingerprint,
          },
        });
        setInfo(
          "Aviso aprovado e programado. Acompanhe os resultados por destinatário.",
        );
        setConfirmed(false);
      } else if (action === "test") {
        await apiJson("/v1/campaigns/" + campaignId + "/test-email", {
          method: "POST",
          body: { email: testEmail },
        });
        setInfo(
          "Mensagem de teste colocada na fila. O modo atual é " +
            config.data?.mode +
            ".",
        );
      } else setInfo("Rascunho salvo no módulo de Campanhas.");
      void client.invalidateQueries({ queryKey: ["mail-campaigns"] });
      void client.invalidateQueries({
        queryKey: ["campaign-approved-recipients"],
      });
      void client.invalidateQueries({ queryKey: ["campaigns"] });
    },
  });
  function update<K extends keyof Input>(key: K, value: Input[K]) {
    setInput((old) => ({ ...old, [key]: value }));
    setFinal(null);
    setConfirmed(false);
  }
  const row = campaigns.data?.items.find((c) => c.id === id),
    locked = Boolean(row && row.status !== "Rascunho");
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="COMUNICAÇÃO DIRIGIDA"
        title="Avisos por e-mail"
        description="Use os contatos e vínculos do CRM, revise o público e acompanhe uma mensagem individual por endereço."
      />
      <Link to="/campanhas" className="text-primary underline">
        Consultar todas as campanhas existentes
      </Link>
      {info && <p role="status">{info}</p>}
      {mutation.error && (
        <p role="alert" className="text-destructive">
          {mutation.error.message}
        </p>
      )}
      <Panel title="Rascunho e conteúdo">
        <SelectField
          label="Abrir aviso existente"
          value={id}
          onChange={(v) => {
            setId(v);
            setFinal(null);
            setPool(null);
            setConfirmed(false);
            const c = campaigns.data?.items.find((c) => c.id === v);
            if (c) {
              setInput({
                ...c,
                minPeriod: String(c.minPeriod || ""),
                maxPeriod: String(c.maxPeriod || ""),
              });
              setManual(Boolean(c.recipientIds));
              setSelected(c.recipientIds || []);
            } else {
              setInput({ ...input, title: "", subject: "", body: "" });
            }
          }}
          options={[
            { value: "", label: "Novo aviso" },
            ...(campaigns.data?.items.filter((c) => c.audiences) || []).map(
              (c) => ({ value: c.id, label: c.title + " · " + c.status }),
            ),
          ]}
        />
        <fieldset
          disabled={!edit || locked || mutation.isPending}
          className="grid min-w-0 gap-4"
        >
          <TextField
            label="Nome do aviso"
            value={input.title}
            onChange={(v) => update("title", v)}
            required
          />
          <TextField
            label="Assunto do e-mail"
            value={input.subject}
            onChange={(v) => update("subject", v)}
            required
          />
          <label className="grid gap-2 font-medium">
            Mensagem
            <Textarea
              value={input.body}
              maxLength={5000}
              onChange={(e) => update("body", e.target.value)}
            />
          </label>
          <p className="text-sm text-muted-foreground">
            Use {"{{primeiro_nome}}"} para personalizar. Endereços dos
            destinatários nunca são colocados em CC ou CCO.
          </p>
          <fieldset className="grid gap-2 sm:grid-cols-2">
            <legend className="mb-2 font-semibold">
              Combinar públicos por vínculo
            </legend>
            {[
              { id: "students", label: "Somente estudantes" },
              { id: "teachers", label: "Somente docentes" },
              {
                id: "staff",
                label: "Somente técnicos administrativos (Servidor)",
              },
              { id: "alumni", label: "Somente egressos" },
            ].map((g) => (
              <label key={g.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={input.audiences.includes(g.id)}
                  onChange={(e) =>
                    update(
                      "audiences",
                      e.target.checked
                        ? [...input.audiences, g.id]
                        : input.audiences.filter((v) => v !== g.id),
                    )
                  }
                />
                {g.label}
              </label>
            ))}
          </fieldset>
          <fieldset className="grid gap-2">
            <legend className="font-semibold">Campus ou unidade</legend>
            {units.map((u) => (
              <label key={u.id} className="flex gap-2">
                <input
                  type="checkbox"
                  checked={input.unitIds.includes(u.id)}
                  onChange={(e) =>
                    update(
                      "unitIds",
                      e.target.checked
                        ? [...input.unitIds, u.id]
                        : input.unitIds.filter((v) => v !== u.id),
                    )
                  }
                />
                {u.name}
              </label>
            ))}
          </fieldset>
          <SelectField
            label="Curso ou setor"
            value={input.courses[0] || ""}
            onChange={(v) => update("courses", v ? [v] : [])}
            options={[
              { value: "", label: "Todos" },
              ...courses.map((c) => ({ value: c, label: c })),
            ]}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label="Período inicial"
              type="number"
              value={input.minPeriod}
              onChange={(v) => update("minPeriod", v)}
            />
            <TextField
              label="Período final"
              type="number"
              value={input.maxPeriod}
              onChange={(v) => update("maxPeriod", v)}
            />
          </div>
          <p className="text-sm text-muted-foreground">
            Turmas não possuem cadastro próprio nesta base. Os filtros usam os
            cursos, períodos e unidades registrados em cada vínculo.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => mutation.mutate({ action: "save" })}>
              Salvar rascunho
            </Button>
            <Button
              variant="outline"
              onClick={() => mutation.mutate({ action: "preview" })}
            >
              Carregar prévia de destinatários
            </Button>
          </div>
        </fieldset>
        {locked && (
          <p>
            Conteúdo e público estão congelados após aprovação. Consulte os
            resultados abaixo.
          </p>
        )}
      </Panel>
      {pool && !locked && (
        <Panel title="Pessoas e exclusões">
          <p>
            {pool.stats.matched} pessoa(s) nos filtros; {pool.total} endereço(s)
            apto(s). Sem e-mail: {pool.stats.missingEmail}; inválido:{" "}
            {pool.stats.invalidEmail}; sem consentimento: {pool.stats.noConsent}
            ; duplicados: {pool.stats.duplicates}.
          </p>
          <label className="flex gap-2">
            <input
              type="checkbox"
              checked={manual}
              onChange={(e) => {
                setManual(e.target.checked);
                setFinal(null);
                setConfirmed(false);
              }}
            />
            Selecionar pessoas individualmente
          </label>
          <p className="text-sm text-muted-foreground">
            Amostra de até 50 destinatários. Sem seleção individual, a
            confirmação abrange todos os endereços aptos dos filtros.
          </p>
          {pool.items.map((p) => (
            <label
              key={p.id}
              className="flex items-start gap-2 rounded border p-3"
            >
              {manual && (
                <input
                  type="checkbox"
                  checked={selected.includes(p.id)}
                  onChange={(e) => {
                    setSelected(
                      e.target.checked
                        ? [...selected, p.id]
                        : selected.filter((id) => id !== p.id),
                    );
                    setFinal(null);
                    setConfirmed(false);
                  }}
                />
              )}
              <span>
                {p.name}
                <span className="block break-all text-sm text-muted-foreground">
                  {p.destination}
                </span>
              </span>
            </label>
          ))}
          {pool.items[0] && (
            <article className="rounded bg-muted p-4">
              <h3 className="font-semibold">
                Prévia individual: {pool.items[0].subject}
              </h3>
              <p className="whitespace-pre-wrap">{pool.items[0].body}</p>
            </article>
          )}
          <Button
            disabled={mutation.isPending || !edit}
            onClick={() => mutation.mutate({ action: "review" })}
          >
            Revisar público final
          </Button>
        </Panel>
      )}
      {final && !locked && (
        <Panel title="Confirmação explícita">
          <p>
            {final.total} endereço(s) apto(s) no público final. Alterações nos
            vínculos ou contatos exigem uma nova revisão.
          </p>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            Confirmo o público final de {final.total} destinatário(s) e autorizo
            o aviso no modo de envio atual.
          </label>
          <Button
            disabled={
              !confirmed ||
              !final.total ||
              role !== "admin" ||
              mutation.isPending ||
              !config.data?.ready
            }
            onClick={() => mutation.mutate({ action: "send" })}
          >
            Confirmar e programar aviso
          </Button>
          <p className="text-sm text-muted-foreground">
            Somente o administrador aprova e programa.
          </p>
        </Panel>
      )}
      <Panel title="Envio de teste">
        {id && (
          <p className="text-sm">
            Os resultados deste teste aparecem abaixo, no registro deste aviso,
            por endereço e situação de envio.
          </p>
        )}
        <TextField
          label="E-mail de teste autorizado"
          type="email"
          value={testEmail}
          onChange={setTestEmail}
        />
        <Button
          variant="outline"
          disabled={
            !edit ||
            !input.subject ||
            !testEmail ||
            mutation.isPending ||
            !config.data?.ready
          }
          onClick={() => mutation.mutate({ action: "test" })}
        >
          Enfileirar e-mail de teste
        </Button>
      </Panel>
      {id && (
        <Panel title="Público confirmado deste aviso">
          <p>
            {approved.data?.items.length || 0} destinatário(s) confirmado(s). Os
            filtros selecionados permanecem no formulário deste registro.
          </p>
          {approved.error && <p role="alert">{approved.error.message}</p>}
          {!approved.data?.items.length && (
            <p className="text-sm">
              Enquanto o aviso estiver em rascunho, use “Revisar público final”
              para conferir quem será incluído.
            </p>
          )}
          <div className="max-h-72 overflow-auto rounded focus-visible:outline-2 focus-visible:outline-primary" tabIndex={0} role="region" aria-label="Prévia dos destinatários">
            {approved.data?.items.map((p) => (
              <p key={p.id} className="break-words border-b py-2">
                {p.name} · {p.destination}
              </p>
            ))}
          </div>
        </Panel>
      )}
      {id && (
        <Panel title="Resultados por destinatário">
          {deliveries.error && <p role="alert">{deliveries.error.message}</p>}
          {deliveries.data?.items.length === 0 && (
            <p>Aguardando a geração e o processamento da fila.</p>
          )}
          {deliveries.data?.items.map((d) => (
            <div key={d.id} className="space-y-2 rounded border p-3">
              <p className="break-words">
                {d.destination} · {mailLabels[d.status]} · tentativa{" "}
                {d.attempts}
              </p>
              {d.error && <p>{d.error}</p>}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={() =>
                    void apiJson<{ items: typeof events }>(
                      "/v1/mail/" + d.id + "/events",
                    ).then((r) => setEvents(r.items))
                  }
                >
                  Consultar eventos de {d.destination}
                </Button>
                {d.status === "transient" && edit && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      void apiJson("/v1/mail/" + d.id + "/retry", {
                        method: "POST",
                      })
                        .then(() => {
                          setInfo("Nova tentativa solicitada.");
                          void deliveries.refetch();
                        })
                        .catch((e) => setInfo(e.message))
                    }
                  >
                    Reprocessar {d.destination}
                  </Button>
                )}
              </div>
            </div>
          ))}
          {events.map((e, i) => (
            <p key={i} className="text-sm">
              {new Date(e.created_at).toLocaleString("pt-BR")} ·{" "}
              {mailLabels[e.status]} · {e.detail}
            </p>
          ))}
        </Panel>
      )}
      {id && row && (
        <PublicationPanel
          key={id}
          id={id}
          title={input.title}
          body={input.body}
          edit={edit}
          dirty={input.title !== row.title || input.body !== row.body}
        />
      )}
    </div>
  );
}
