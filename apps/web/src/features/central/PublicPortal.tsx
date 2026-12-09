import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiJson } from "@/lib/api";
import {requestId as newRequestId} from '@/lib/request-id';
import { Panel, SelectField, TextField, WrapButton as Button } from "./ui";
import { Textarea } from "@/components/ui/textarea";
interface Config {
  units: { id: string; name: string }[];
  courses: { unit_id: string; name: string }[];
  email: string;
}
interface Article {
  id: string;
  title: string;
  body: string;
  category: string;
  unit: string;
  sector: string;
  official_url: string;
  reviewed_at: string;
}
interface Notice {
  id: string;
  title: string;
  body: string;
  topic: string;
  course: string;
  unit: string;
  event_at: string | null;
}
interface Slot {
  id: string;
  service: string;
  sector: string;
  unit: string;
  starts_at: string;
  ends_at: string;
  available: number;
}
interface Poll {
  id: string;
  title: string;
  question: string;
  options: string[];
}
function preference() {
  try {
    return JSON.parse(
      localStorage.getItem("upe-portal-preferences") || "{}",
    ) as { unitId?: string; course?: string; topic?: string };
  } catch {
    return {};
  }
}
function voter() {
  try {
    const old = localStorage.getItem("upe-portal-voter");
    if (old) return old;
    const id = newRequestId();
    localStorage.setItem("upe-portal-voter", id);
    return id;
  } catch {
    return newRequestId();
  }
}
export function calendarFile(
  id: string,
  title: string,
  start: string,
  end?: string,
) {
  const esc = (v: string) =>
    v
      .replaceAll("\\", "\\\\")
      .replaceAll("\n", "\\n")
      .replaceAll(",", "\\,")
      .replaceAll(";", "\\;")
      .replace(/[\r]/g, "");
  const utc = (d: string) =>
    new Date(d)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//UPE Conecta//Calendario//PT-BR",
    "BEGIN:VEVENT",
    "UID:" + esc(id) + "@upe-conecta",
    "DTSTAMP:" + utc(new Date().toISOString()),
    "DTSTART:" + utc(start),
    "DTEND:" +
      utc(end || new Date(new Date(start).getTime() + 3600000).toISOString()),
    "SUMMARY:" + esc(title),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  const url = URL.createObjectURL(
      new Blob([body], { type: "text/calendar;charset=utf-8" }),
    ),
    a = document.createElement("a");
  a.href = url;
  a.download = "upe-agendamento.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function PublicPortal({
  config,
  category,
  ticketToken = "",
}: {
  config: Config;
  category: string;
  ticketToken?: string;
}) {
  const client = useQueryClient();
  const [prefs, setPrefs] = useState(preference),
    [tab, setTab] = useState(
      new URLSearchParams(location.search).get("aba") || "guia",
    ),
    [search, setSearch] = useState(""),
    [info, setInfo] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [slotId, setSlotId] = useState(""),
    [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [requestId, setRequestId] = useState(newRequestId());
  const [reservationToken, setReservationToken] = useState(
      location.hash.startsWith("#reserva=") ? location.hash.slice(9) : "",
    ),
    [reservationLink, setReservationLink] = useState("");
  const [choices, setChoices] = useState<Record<string, string>>({}),
    [comments, setComments] = useState<Record<string, string>>({});
  const unitId = prefs.unitId || "",
    course = prefs.course || "",
    topic = prefs.topic || "";
  function pref(key: string, value: string) {
    const p = { ...prefs, [key]: value };
    setPrefs(p);
    try {
      localStorage.setItem("upe-portal-preferences", JSON.stringify(p));
    } catch {
      setInfo("Não foi possível salvar as preferências neste navegador.");
    }
  }
  const guide = useQuery({
    queryKey: ["portal-public-guide", unitId, search, category],
    queryFn: () =>
      apiJson<{ items: Article[] }>(
        "/public/guide?" +
          new URLSearchParams({
            unitId,
            q: search,
            category: search ? "" : category,
          }),
      ),
    enabled: tab === "guia",
  });
  const board = useQuery({
    queryKey: ["portal-public-board", unitId, course, topic],
    queryFn: () =>
      apiJson<{ items: Notice[] }>(
        "/public/board?" + new URLSearchParams({ unitId, course, topic }),
      ),
    enabled: tab === "mural",
  });
  const slots = useQuery({
    queryKey: ["portal-public-slots", unitId],
    queryFn: () =>
      apiJson<{ items: Slot[] }>(
        "/public/slots?" + new URLSearchParams({ unitId }),
      ),
    enabled: tab === "plantoes",
  });
  const polls = useQuery({
    queryKey: ["portal-public-polls", unitId, ticketToken],
    queryFn: () =>
      apiJson<{ items: Poll[] }>("/public/polls", {
        method: "POST",
        body: { unitId, ticketToken },
      }),
    enabled: tab === "escuta",
  });
  const reservation = useQuery({
    queryKey: ["portal-private-booking", reservationToken],
    queryFn: () =>
      apiJson<{
        id: string;
        service: string;
        starts_at: string;
        ends_at: string;
        status: string;
      }>("/public/bookings/access", {
        method: "POST",
        body: { token: reservationToken },
      }),
    enabled: !!reservationToken,
    retry: false,
  });
  const slot = slots.data?.items.find((s) => s.id === slotId);
  async function submit(path: string, body: unknown) {
    setError("");
    setInfo("");
    setBusy(true);
    try {
      const r = await apiJson<{ token?: string; link?: string }>(path, {
        method: "POST",
        body,
      });
      await client.invalidateQueries({
        predicate: (q) => String(q.queryKey[0]).startsWith("portal-"),
      });
      return r;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-label="Guia, mural e serviços" className="space-y-4">
      <nav aria-label="Portal da comunidade" className="flex flex-wrap gap-2">
        {[
          ["guia", "Guia e FAQ"],
          ["mural", "Mural acadêmico"],
          ["plantoes", "Plantões"],
          ["escuta", "Escuta acadêmica"],
        ].map(([key, label]) => (
          <Button
            key={key}
            variant={tab === key ? "default" : "outline"}
            onClick={() => setTab(key!)}
          >
            {label}
          </Button>
        ))}
        <Button asChild variant="outline">
          <a href="/central/?contato=sistema#enviar-sistema">
            Enviar pelo sistema
          </a>
        </Button>
        <Button asChild variant="outline">
          <a
            href={
              config.email
                ? "mailto:" + config.email
                : "/central/?contato=email#enviar-email"
            }
          >
            Enviar por e-mail
          </a>
        </Button>
      </nav>
      <SelectField
        label="Campus ou unidade de preferência"
        value={unitId}
        onChange={(v) => pref("unitId", v)}
        options={[
          { value: "", label: "Todas as unidades publicadas" },
          ...config.units.map((u) => ({ value: u.id, label: u.name })),
        ]}
      />
      <p className="text-sm text-muted-foreground">
        As preferências ficam somente neste aparelho.{" "}
        {ticketToken
          ? "Você está em um link privado: reservas e enquetes podem ser vinculadas ao atendimento."
          : ""}
      </p>
      {(error ||
        guide.error ||
        board.error ||
        slots.error ||
        polls.error ||
        reservation.error) && (
        <p role="alert">
          {error ||
            guide.error?.message ||
            board.error?.message ||
            slots.error?.message ||
            polls.error?.message ||
            reservation.error?.message}
        </p>
      )}
      {info && <p role="status">{info}</p>}
      {tab === "guia" && (
        <Panel title="O que você precisa fazer?">
          <TextField
            label="Buscar pergunta ou serviço"
            value={search}
            onChange={setSearch}
          />
          <p className="text-sm">
            Busque por declaração, edital, matrícula ou outra necessidade.
            {category && !search
              ? " Sugestões para a categoria " + category + "."
              : ""}
          </p>
          {guide.isPending ? (
            <p>Buscando orientações…</p>
          ) : !guide.data?.items.length ? (
            <p>
              Nenhuma orientação publicada para esta busca. Você pode enviar sua
              dúvida abaixo.
            </p>
          ) : (
            guide.data.items.map((a) => (
              <details key={a.id} className="rounded border p-4">
                <summary className="cursor-pointer font-semibold">
                  {a.title}
                </summary>
                <p className="mt-3 whitespace-pre-wrap break-words">{a.body}</p>
                <p className="mt-3 text-sm">
                  {a.unit} · Setor: {a.sector} · Revisado em{" "}
                  {new Date(a.reviewed_at).toLocaleDateString("pt-BR")}
                </p>
                {a.official_url && (
                  <a
                    className="mt-2 inline-block underline"
                    target="_blank"
                    rel="noreferrer"
                    href={a.official_url}
                  >
                    Consultar link oficial
                  </a>
                )}
              </details>
            ))
          )}
        </Panel>
      )}
      {tab === "mural" && (
        <Panel title="Mural acadêmico">
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField
              label="Curso de preferência"
              value={course}
              onChange={(v) => pref("course", v)}
              options={[
                { value: "", label: "Todos os cursos" },
                ...Array.from(
                  new Set(
                    config.courses
                      .filter((c) => !unitId || c.unit_id === unitId)
                      .map((c) => c.name),
                  ),
                ).map((c) => ({ value: c, label: c })),
              ]}
            />
            <TextField
              label="Filtrar tema do mural"
              value={topic}
              onChange={(v) => pref("topic", v)}
            />
          </div>
          {board.isPending ? (
            <p>Consultando avisos…</p>
          ) : !board.data?.items.length ? (
            <p>Nenhum aviso público corresponde às suas preferências.</p>
          ) : (
            board.data.items.map((n) => (
              <article key={n.id} className="space-y-3 rounded border p-4">
                <h3 className="text-lg font-semibold">{n.title}</h3>
                <p className="text-sm">
                  {n.unit} · {n.course || "Todos os cursos"} ·{" "}
                  {n.topic || "Aviso acadêmico"}
                </p>
                <p className="whitespace-pre-wrap break-words">{n.body}</p>
                {n.event_at && (
                  <>
                    <p>{new Date(n.event_at).toLocaleString("pt-BR")}</p>
                    <Button
                      variant="outline"
                      onClick={() => calendarFile(n.id, n.title, n.event_at!)}
                    >
                      Adicionar ao calendário
                    </Button>
                  </>
                )}
              </article>
            ))
          )}
        </Panel>
      )}
      {tab === "plantoes" && (
        <Panel title="Reservar um plantão">
          {reservation.data && (
            <article className="space-y-3 rounded border p-4">
              <h3 className="font-semibold">
                Sua reserva: {reservation.data.service}
              </h3>
              <p>
                {new Date(reservation.data.starts_at).toLocaleString("pt-BR")} ·{" "}
                {reservation.data.status === "confirmed"
                  ? "Confirmada"
                  : "Cancelada"}
              </p>
              {reservationLink && (
                <p className="break-all text-sm">
                  Guarde seu link privado:{" "}
                  <a className="underline" href={reservationLink}>
                    Consultar reserva
                  </a>
                </p>
              )}
              {reservation.data.status === "confirmed" && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    onClick={() =>
                      calendarFile(
                        reservation.data!.id,
                        reservation.data!.service,
                        reservation.data!.starts_at,
                        reservation.data!.ends_at,
                      )
                    }
                  >
                    Adicionar reserva ao calendário
                  </Button>
                  <Button
                    disabled={busy}
                    variant="outline"
                    onClick={async () => {
                      const r = await submit("/public/bookings/cancel", {
                        token: reservationToken,
                      });
                      if (r) {
                        setInfo("Reserva cancelada. A vaga foi liberada.");
                        setRequestId(newRequestId());
                      }
                    }}
                  >
                    Cancelar reserva e liberar vaga
                  </Button>
                </div>
              )}
            </article>
          )}
          <SelectField
            label="Horário disponível"
            value={slotId}
            onChange={setSlotId}
            options={[
              { value: "", label: "Escolha um plantão" },
              ...(slots.data?.items || []).map((s) => ({
                value: s.id,
                label: `${s.service} · ${s.unit} · ${new Date(s.starts_at).toLocaleString("pt-BR")} · ${s.available} vagas`,
              })),
            ]}
          />
          {slot && (
            <p>
              {slot.sector} ·{" "}
              {new Date(slot.ends_at).toLocaleTimeString("pt-BR", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          )}
          <form
            className="grid gap-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const r = await submit("/public/bookings", {
                slotId,
                name,
                email,
                requestId,
                ticketToken,
                website: "",
              });
              if (r?.token) {
                setReservationToken(r.token);
                setReservationLink(r.link || "");
                if (!ticketToken) location.hash = "reserva=" + r.token;
                setInfo(
                  "Reserva confirmada. Guarde o link privado; o comprovante foi registrado na fila de e-mail.",
                );
              }
            }}
          >
            <TextField
              label="Nome para a reserva"
              required
              value={name}
              onChange={setName}
            />
            <TextField
              label="E-mail para a reserva"
              required
              type="email"
              value={email}
              onChange={setEmail}
            />
            <Button disabled={busy || !slot || slot.available < 1}>
              Confirmar reserva
            </Button>
          </form>
          <p className="text-sm text-muted-foreground">
            O lembrete é programado 24 horas antes quando a reserva é feita com
            essa antecedência.
          </p>
        </Panel>
      )}
      {tab === "escuta" && (
        <Panel title="Sua opinião ajuda a melhorar">
          {polls.isPending ? (
            <p>Consultando enquetes…</p>
          ) : !polls.data?.items.length ? (
            <p>Nenhuma enquete disponível agora.</p>
          ) : (
            polls.data.items.map((p) => (
              <form
                key={p.id}
                className="space-y-3 rounded border p-4"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const r = await submit("/public/polls/" + p.id + "/vote", {
                    voterId: voter(),
                    ticketToken,
                    choice: Number(choices[p.id]),
                    comment: comments[p.id] || "",
                  });
                  if (r)
                    setInfo("Resposta registrada. Obrigado por participar.");
                }}
              >
                <h3 className="font-semibold">{p.title}</h3>
                <SelectField
                  label={p.question}
                  value={choices[p.id] ?? ""}
                  onChange={(v) => setChoices({ ...choices, [p.id]: v })}
                  options={[
                    { value: "", label: "Escolha uma opção" },
                    ...p.options.map((label, i) => ({
                      value: String(i),
                      label,
                    })),
                  ]}
                />
                <label className="grid gap-2">
                  Comentário opcional (evite dados pessoais)
                  <Textarea
                    maxLength={1000}
                    value={comments[p.id] || ""}
                    onChange={(e) =>
                      setComments({ ...comments, [p.id]: e.target.value })
                    }
                  />
                </label>
                <Button
                  disabled={
                    busy || choices[p.id] === undefined || choices[p.id] === ""
                  }
                >
                  Enviar opinião
                </Button>
              </form>
            ))
          )}
        </Panel>
      )}
    </section>
  );
}
