import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Bolt, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/app/PageHeader";
import { apiJson } from "@/lib/api";
import {
  useInstitution,
  useInstitutionMutation,
  useInstitutionQuery,
} from "./context";
import { Feedback, QueryState, displayDate, useInstitutionRole } from "./ui";

interface AutomationData {
  rules: Array<{ code: string; enabled: boolean }>;
  runs: Array<{
    id: string;
    code: string;
    outcome: string;
    type: string;
    created_at: string;
    payload: { personId?: string; projectId?: string; taskId?: string };
  }>;
}
const rules: Record<string, { title: string; description: string }> = {
  participation_relationship: {
    title: "Participação confirmada → vínculo de extensão",
    description:
      "A confirmação de participação em um projeto acrescenta um vínculo ativo de extensão. O vínculo principal, incluindo o de egresso, permanece intacto.",
  },
  overdue_followup: {
    title: "Prazo vencido → próxima ação",
    description:
      "Um processo institucional com prazo vencido gera uma tarefa de acompanhamento para o responsável. Reprocessamentos não criam cópias.",
  },
};
export default function AutomationsPage() {
  const query = useInstitutionQuery<AutomationData>("automations"),
    { unitId } = useInstitution(),
    { admin } = useInstitutionRole(),
    mutation = useInstitutionMutation();
  const jobs = useQuery({
    queryKey: ["jobs", "operational"],
    queryFn: () =>
      apiJson<{
        items: Array<{
          id: string;
          type: string;
          status: string;
          attempts: number;
          maxAttempts: number;
        }>;
      }>("/v1/jobs?limit=20"),
    enabled: admin,
    refetchInterval: 10000,
  });
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="AÇÕES COM ORIGEM E RASTREABILIDADE"
        title="Automações"
        description="Regras explícitas ligadas a eventos registrados. Nenhuma regra envia mensagens ou substitui a aprovação da equipe."
        actions={
          <Button
            variant="outline"
            onClick={() => {
              void query.refetch();
              if (admin) void jobs.refetch();
            }}
          >
            <RefreshCw aria-hidden />
            Atualizar
          </Button>
        }
      />
      <QueryState pending={query.isPending} error={query.error} />
      <div className="grid gap-4 md:grid-cols-2">
        {query.data?.rules.map((r) => (
          <Card key={r.code}>
            <CardContent className="space-y-4 pt-6">
              <div className="flex items-center justify-between">
                <Bolt className="text-primary" aria-hidden />
                <Badge variant={r.enabled ? "success" : "muted"}>
                  {r.enabled ? "Ativa" : "Pausada"}
                </Badge>
              </div>
              <h2 className="text-lg font-semibold">{rules[r.code]?.title}</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {rules[r.code]?.description}
              </p>
              {admin && (
                <Button
                  variant="outline"
                  disabled={mutation.isPending}
                  onClick={() =>
                    mutation.mutate({
                      path: `/v1/institution/automations/${r.code}`,
                      body: { unitId, enabled: !r.enabled },
                    })
                  }
                >
                  {r.enabled ? "Pausar regra" : "Ativar regra"}
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Confirmações são avaliadas no momento do registro. O worker também
        verifica eventos pendentes e prazos a cada hora. Ao ativar uma regra,
        eventos anteriores ainda não processados podem ser avaliados.
      </p>
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Execuções e seus disparadores</h2>
        {!query.data?.runs.length && (
          <p className="rounded-xl border border-dashed bg-card p-6 text-sm text-muted-foreground">
            Nenhuma execução registrada nesta unidade.
          </p>
        )}
        <ul className="space-y-2">
          {query.data?.runs.map((r) => (
            <li
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4"
            >
              <div>
                <p className="text-sm font-semibold">{rules[r.code]?.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Disparo:{" "}
                  {r.type === "participation.confirmed"
                    ? "participação confirmada"
                    : "prazo de processo vencido"}{" "}
                  · {displayDate(r.created_at)} ·{" "}
                  {r.outcome === "created"
                    ? "Ação criada"
                    : "Nenhuma nova ação necessária"}
                </p>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link
                  to={
                    r.payload.personId
                      ? `/comunidade?pessoa=${r.payload.personId}`
                      : r.payload.taskId
                        ? `/processos?processo=${r.payload.taskId}`
                        : "/radar"
                  }
                >
                  Abrir origem
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      </section>
      {admin && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">Fila operacional</h2>
          <p className="text-xs text-muted-foreground">
            Últimas 20 tarefas. Campanhas são canceladas no próprio módulo para
            manter o público consistente.
          </p>
          <Feedback error={jobs.error} />
          <ul className="space-y-2">
            {jobs.data?.items.map((j) => (
              <li
                key={j.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4"
              >
                <div>
                  <p className="text-sm font-medium">
                    {j.type === "campaign.generate"
                      ? "Gerar caixa de saída"
                      : j.type === "institution.scan"
                        ? "Avaliar eventos e prazos"
                        : j.type === "auth.cleanup"
                          ? "Manutenção de sessões"
                          : "Verificação do sistema"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {
                      (
                        {
                          pending: "Pendente",
                          running: "Em execução",
                          failed: "Falhou",
                          completed: "Concluída",
                          cancelled: "Cancelada",
                        } as Record<string, string>
                      )[j.status]
                    }{" "}
                    · Tentativas {j.attempts}/{j.maxAttempts}
                  </p>
                </div>
                <div className="flex gap-2">
                  {["failed", "cancelled"].includes(j.status) && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={mutation.isPending}
                      onClick={() =>
                        mutation.mutate(
                          { path: `/v1/jobs/${j.id}/retry` },
                          { onSuccess: () => void jobs.refetch() },
                        )
                      }
                    >
                      Tentar novamente
                    </Button>
                  )}
                  {["pending", "running"].includes(j.status) &&
                    j.type !== "campaign.generate" && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={mutation.isPending}
                        onClick={() =>
                          mutation.mutate(
                            { path: `/v1/jobs/${j.id}/cancel` },
                            { onSuccess: () => void jobs.refetch() },
                          )
                        }
                      >
                        Cancelar tarefa
                      </Button>
                    )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Feedback error={mutation.error} />
    </div>
  );
}
