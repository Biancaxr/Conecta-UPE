import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiJson } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import PublicPortal from './PublicPortal';
import {requestId as newRequestId} from '@/lib/request-id';
interface Config {
  email: string;
  baseUrl: string;
  testMode: boolean;
  units: { id: string; name: string }[];
  categories: { id: string; name: string }[];
  courses: { unit_id: string; name: string }[];
}

export default function PublicCentral() {
  const tracking = window.location.pathname.includes("/acompanhar");
  const query = useQuery({
    queryKey: ["public-central"],
    queryFn: () => apiJson<Config>("/public/central"),
    retry: false,
  });
  const [form, setForm] = useState({
    name: "",
    email: "",
    category: "",
    message: "",
    course: "",
    unitId: new URLSearchParams(window.location.search).get("unidade") || "",
    website: "",
  });
  const [offline, setOffline] = useState(!navigator.onLine),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    protocol: string;
    testMode: boolean;
    testLink?: string;
  } | null>(null);
  const requestId = useRef(newRequestId());
  const privateTicket = useQuery({
    queryKey: ["private-ticket", window.location.hash],
    queryFn: () =>
      apiJson<{
        protocol: string;
        status: string;
        category: string;
        messages: { body: string; author: string; created_at: string }[];
      }>("/public/central/access", {
        method: "POST",
        body: { token: window.location.hash.slice(1) },
      }),
    enabled: tracking,
    retry: false,
  });
  useEffect(() => {
    const online = () => setOffline(!navigator.onLine);
    window.addEventListener("online", online);
    window.addEventListener("offline", online);
    if (window.location.pathname === "/central")
      history.replaceState(
        null,
        "",
        "/central/" + window.location.search + window.location.hash,
      );
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", online);
    };
  }, []);
  useEffect(() => {
    if (query.data)
      setForm((f) => ({
        ...f,
        unitId: query.data.units.some((u) => u.id === f.unitId)
          ? f.unitId
          : query.data.units[0]?.id || "",
        category: f.category || query.data.categories[0]?.name || "",
      }));
  }, [query.data]);
  const c = query.data;
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (offline) {
      setError(
        "O envio precisa de internet. Seu texto permanece nesta página.",
      );
      return;
    }
    setBusy(true);
    try {
      setResult(
        await apiJson("/public/central", {
          method: "POST",
          body: { ...form, requestId: requestId.current },
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main id="central-main" className="min-h-dvh bg-background text-foreground">
      <header className="bg-primary px-5 py-7 text-primary-foreground">
        <div className="mx-auto flex max-w-3xl items-center gap-4">
          <img
            className="h-14 w-auto"
            src={import.meta.env.BASE_URL + "upe-negativo.png"}
            alt="Universidade de Pernambuco"
          />
          <div>
            <p className="text-xs uppercase tracking-widest">UPE Conecta</p>
            <h1 className="text-2xl font-bold">Central de Dúvidas</h1>
            <p className="mt-1 text-sm">
              Orientação e atendimento à comunidade acadêmica
            </p>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6">
        {offline && (
          <p
            role="status"
            className="rounded border border-amber-600 bg-amber-50 p-4 text-amber-950"
          >
            Você está sem conexão. O envio e a consulta precisam de internet. O
            que você digitou permanece nesta página; não feche a aba.
          </p>
        )}
        <div className="rounded-xl border bg-card p-5">
          <p>
            A Central abre diretamente pelo navegador, sem login administrativo.
          </p>
          <p className="mt-3 text-sm">O UPE Conecta pode ser adicionado à tela inicial nos navegadores compatíveis. No iPhone, use Compartilhar e Adicionar à Tela de Início no Safari. O ícone abre a página inicial do CRM.</p>
        </div>
        {query.data&&<PublicPortal config={query.data} category={form.category} ticketToken={tracking?window.location.hash.slice(1):''}/>}
        {tracking ? (
          <section className="space-y-4 rounded-xl border bg-card p-5">
            <h2 className="text-xl font-semibold">Acompanhar atendimento</h2>
            {privateTicket.isPending && (
              <p role="status">Consultando link privado…</p>
            )}
            {privateTicket.error && (
              <p role="alert">{privateTicket.error.message}</p>
            )}
            {privateTicket.data && (
              <>
                <p className="break-words font-semibold">
                  Protocolo {privateTicket.data.protocol}
                </p>
                <p>
                  {
                    (
                      {
                        open: "Aberto",
                        in_progress: "Em atendimento",
                        resolved: "Respondido",
                        cancelled: "Cancelado",
                      } as Record<string, string>
                    )[privateTicket.data.status]
                  }{" "}
                  · {privateTicket.data.category}
                </p>
                {privateTicket.data.messages.map((m, i) => (
                  <article key={i} className="rounded-lg bg-muted p-4">
                    <p className="text-sm font-medium">
                      {m.author} ·{" "}
                      {new Date(m.created_at).toLocaleString("pt-BR")}
                    </p>
                    <p className="mt-2 whitespace-pre-wrap break-words">
                      {m.body}
                    </p>
                  </article>
                ))}
                <p className="text-sm text-muted-foreground">
                  Este link é privado. Não o compartilhe.
                </p>
              </>
            )}
            <a href="/central/" className="block text-primary underline">
              Voltar à Central
            </a>
          </section>
        ) : result ? (
          <section
            className="space-y-4 rounded-xl border bg-card p-6"
            aria-live="polite"
          >
            <h2 className="text-xl font-semibold">Dúvida recebida</h2>
            <p className="break-words text-lg font-bold">
              Protocolo {result.protocol}
            </p>
            <p>
              Guarde este protocolo. O link privado de acompanhamento foi
              colocado na fila de e-mail para o endereço informado.
            </p>
            {result.testMode && (
              <div className="rounded bg-muted p-4">
                <p>
                </p>
                {result.testLink && (
                  <a
                    className="mt-2 block text-primary underline"
                    href={result.testLink}
                  >
                    Abrir link privado do comprovante de teste
                  </a>
                )}
              </div>
            )}
            <Button
              onClick={() => {
                setResult(null);
                setForm((f) => ({ ...f, message: "" }));
                requestId.current = newRequestId();
              }}
            >
              Enviar outra dúvida
            </Button>
          </section>
        ) : (
          <>
            {query.isPending && (
              <p role="status">Carregando os canais de atendimento…</p>
            )}
            {query.error && (
              <div role="alert" className="rounded border p-4">
                <p>Não foi possível carregar a Central. Confira sua conexão.</p>
                <Button variant="outline" onClick={() => void query.refetch()}>
                  Tentar carregar novamente
                </Button>
              </div>
            )}
            {c && (
              <>
                <section id="enviar-sistema" className="rounded-xl border bg-card p-5">
                  <h2 className="text-xl font-semibold">Enviar pelo sistema</h2>
                  <p className="my-3 text-sm text-muted-foreground">
                    Receba um protocolo e acompanhe a resposta por link privado.
                    Informe um e-mail que você consegue acessar.
                  </p>
                  <form onSubmit={submit} className="grid gap-4">
                    <label className="grid gap-2 font-medium">
                      Nome
                      <Input
                        autoComplete="name"
                        value={form.name}
                        required
                        maxLength={100}
                        onChange={(e) =>
                          setForm({ ...form, name: e.target.value })
                        }
                      />
                    </label>
                    <label className="grid gap-2 font-medium">
                      E-mail para resposta
                      <Input
                        type="email"
                        autoComplete="email"
                        value={form.email}
                        required
                        maxLength={254}
                        onChange={(e) =>
                          setForm({ ...form, email: e.target.value })
                        }
                      />
                    </label>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="grid gap-2 font-medium">
                        Categoria
                        <select
                          aria-label="Categoria"
                          className="min-h-11 min-w-0 rounded border bg-background px-3"
                          value={form.category}
                          onChange={(e) =>
                            setForm({ ...form, category: e.target.value })
                          }
                        >
                          {c.categories.map((a) => (
                            <option key={a.id}>{a.name}</option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-2 font-medium">
                        Campus ou unidade
                        <select
                          aria-label="Campus ou unidade"
                          className="min-h-11 min-w-0 rounded border bg-background px-3"
                          value={form.unitId}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              unitId: e.target.value,
                              course: "",
                            })
                          }
                        >
                          {c.units.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label className="grid gap-2 font-medium">
                      Curso (opcional)
                      <Input
                        value={form.course}
                        maxLength={100}
                        list="public-courses"
                        onChange={(e) =>
                          setForm({ ...form, course: e.target.value })
                        }
                      />
                      <datalist id="public-courses">
                        {c.courses
                          .filter((a) => a.unit_id === form.unitId)
                          .map((a) => (
                            <option key={a.name} value={a.name} />
                          ))}
                      </datalist>
                    </label>
                    <label className="grid gap-2 font-medium">
                      Mensagem
                      <Textarea
                        className="min-h-32"
                        required
                        maxLength={4000}
                        value={form.message}
                        onChange={(e) =>
                          setForm({ ...form, message: e.target.value })
                        }
                      />
                    </label>
                    <label className="hidden" aria-hidden="true">
                      Deixe este campo vazio
                      <input
                        name="website"
                        tabIndex={-1}
                        autoComplete="off"
                        value={form.website}
                        onChange={(e) =>
                          setForm({ ...form, website: e.target.value })
                        }
                      />
                    </label>
                    {error && (
                      <p role="alert" className="text-destructive">
                        {error}
                      </p>
                    )}
                    <p className="text-sm text-muted-foreground">
                      Seus dados serão usados para tratar esta solicitação. O
                      protocolo aparece somente após a confirmação do servidor.
                    </p>
                    <Button
                      type="submit"
                      disabled={
                        busy ||
                        offline ||
                        !c.categories.length ||
                        !c.units.length
                      }
                      className="min-h-11"
                    >
                      {busy
                        ? "Registrando dúvida…"
                        : "Enviar dúvida e gerar protocolo"}
                    </Button>
                  </form>
                </section>
                <section id="enviar-email" className="space-y-3 rounded-xl border bg-card p-5">
                  <h2 className="text-xl font-semibold">Enviar por e-mail</h2>
                  {c.email ? (
                    <>
                      <p>Abra seu aplicativo de e-mail ou copie o endereço:</p>
                      <a
                        className="block break-all font-semibold text-primary underline"
                        href={
                          "mailto:" +
                          c.email +
                          "?subject=" +
                          encodeURIComponent(
                            "Central de Dúvidas · " + form.category,
                          )
                        }
                      >
                        {c.email}
                      </a>
                      <Button asChild variant="outline">
                        <a
                          href={
                            "mailto:" +
                            c.email +
                            "?subject=" +
                            encodeURIComponent(
                              "Central de Dúvidas · " + form.category,
                            )
                          }
                        >
                          Abrir aplicativo de e-mail
                        </a>
                      </Button>
                      <p className="text-sm text-muted-foreground">
                        As mensagens enviadas por este canal são recebidas na
                        caixa institucional.
                      </p>
                    </>
                  ) : (
                    <p>
                      O endereço institucional deste canal ainda está sendo
                      configurado. Use o formulário acima.
                    </p>
                  )}
                </section>
              </>
            )}
          </>
        )}
        <footer className="py-4 text-sm text-muted-foreground">
          Universidade de Pernambuco ·{" "}
          <a href="/" className="underline">
            Acesso da equipe
          </a>
        </footer>
      </div>
    </main>
  );
}
