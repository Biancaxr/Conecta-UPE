import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiJson } from "@/lib/api";
import { Panel, TextField, WrapButton as Button } from "./ui";
interface Publication {
  is_public: boolean;
  status: string;
  topic: string;
  course: string;
  event_at: string | null;
  public_title?: string;
  public_body?: string;
}
export default function PublicationPanel({
  id,
  title,
  body,
  edit,
  dirty,
}: {
  id: string;
  title: string;
  body: string;
  edit: boolean;
  dirty: boolean;
}) {
  const [form, setForm] = useState({
    isPublic: false,
    topic: "",
    course: "",
    eventAt: "",
    reviewed: false,
  });
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const publication = useQuery({
    queryKey: ["campaign-publication", id],
    queryFn: () => apiJson<Publication>("/v1/campaigns/" + id + "/publication"),
  });
  const overlap = useQuery({
    queryKey: ["campaign-overlap", id, title],
    queryFn: () =>
      apiJson<{
        items: { id: string; title: string; recipients: number }[];
        note: string;
      }>("/v1/campaigns/" + id + "/recent-overlap"),
    enabled: edit,
  });
  useEffect(() => {
    setForm((previous) => ({ ...previous, reviewed: false }));
  }, [title, body]);
  useEffect(() => {
    const p = publication.data;
    if (p)
      setForm({
        isPublic: p.is_public,
        topic: p.topic,
        course: p.course,
        eventAt: p.event_at
          ? new Date(
              new Date(p.event_at).getTime() -
                new Date(p.event_at).getTimezoneOffset() * 60000,
            )
              .toISOString()
              .slice(0, 16)
          : "",
        reviewed: false,
      });
  }, [publication.data]);
  async function save(status: string) {
    setBusy(true);
    setMessage("");
    try {
      await apiJson("/v1/campaigns/" + id + "/publication", {
        method: "PUT",
        body: {
          ...form,
          status,
          eventAt: form.eventAt ? new Date(form.eventAt).toISOString() : null,
        },
      });
      await publication.refetch();
      setMessage(
        status === "published"
          ? "Aviso publicado no mural. O envio por e-mail continua dependendo da confirmação do público."
          : "Publicação atualizada.",
      );
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title="Mural acadêmico · publicação pública">
      <p>
        Use o mesmo aviso para e-mail, mural ou ambos. O mural mostra somente a
        versão salva e marcada como pública; publicar não dispara e-mails.
      </p>
      {overlap.data?.items.length ? (
        <div className="rounded border border-amber-600 p-3">
          <p>{overlap.data.note}</p>
          {overlap.data.items.map((c) => (
            <p key={c.id}>
              {c.title}: {c.recipients} endereços confirmados
            </p>
          ))}
        </div>
      ) : null}
      {dirty && (
        <p role="status">
          Salve as alterações do aviso antes de publicar no mural.
        </p>
      )}
      {(message || publication.error) && (
        <p role="status">{message || publication.error?.message}</p>
      )}
      <fieldset disabled={!edit || busy || dirty} className="grid gap-4">
        <label className="flex gap-2">
          <input
            type="checkbox"
            checked={form.isPublic}
            onChange={(e) => setForm({ ...form, isPublic: e.target.checked })}
          />
          Este conteúdo pode ser público
        </label>
        <TextField
          label="Tema do mural"
          value={form.topic}
          onChange={(v) => setForm({ ...form, topic: v })}
        />
        <TextField
          label="Curso no mural (vazio = todos)"
          value={form.course}
          onChange={(v) => setForm({ ...form, course: v })}
        />
        <TextField
          label="Prazo ou evento para calendário (opcional)"
          type="datetime-local"
          value={form.eventAt}
          onChange={(v) => setForm({ ...form, eventAt: v })}
        />
        <article className="min-w-0 rounded border bg-muted p-4">
          <h3 className="font-semibold">Prévia no mural: {title}</h3>
          <p className="whitespace-pre-wrap break-words">{body}</p>
        </article>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            checked={form.reviewed}
            onChange={(e) => setForm({ ...form, reviewed: e.target.checked })}
          />
          Revisei a versão pública e removi informações pessoais.
        </label>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void save("draft")} variant="outline">
            Salvar rascunho do mural
          </Button>
          <Button onClick={() => void save("published")}>
            Publicar no mural
          </Button>
          <Button onClick={() => void save("archived")} variant="outline">
            Arquivar no mural
          </Button>
        </div>
      </fieldset>
      <p className="text-sm">
        Situação:{" "}
        {publication.data?.status === "published"
          ? "Publicado"
          : publication.data?.status === "archived"
            ? "Arquivado"
            : "Rascunho"}
      </p>
    </Panel>
  );
}
