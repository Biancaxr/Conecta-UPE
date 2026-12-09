import { Link } from "react-router";
import { PageHeader } from "@/components/app/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { today } from "@/domain/dates";
import { addDays, useRadar } from "./RadarPage";
import { QueryState } from "./ui";
import { useInstitution } from "./context";
export default function IndicatorsPage() {
  const query = useRadar(today(), addDays(today(), 30)),
    { units, unitId } = useInstitution(),
    c = query.data?.counts;
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="LEITURA INSTITUCIONAL"
        title="Indicadores"
        description={`Dados do servidor · ${units.find((u) => u.id === unitId)?.name || "Unidade ativa"}. Comunidade é institucional; demandas seguem o contexto.`}
      />
      <QueryState pending={query.isPending} error={query.error} />
      {c && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              label: "Pessoas ativas no cadastro",
              value: c.people,
              href: "/comunidade",
            },
            {
              label: "Sem contato pessoal",
              value: c.missingPersonal,
              href: "/comunidade",
            },
            {
              label: "Processos em aberto",
              value: c.openTasks,
              href: "/processos",
            },
            { label: "Processos vencidos", value: c.overdue, href: "/radar" },
            {
              label: "Atendimentos abertos",
              value: c.openTickets,
              href: "/atendimento",
            },
            {
              label: "Campanhas nos próximos 30 dias",
              value: c.scheduledCampaigns,
              href: "/campanhas",
            },
            {
              label: "Encaminhamentos pendentes",
              value: c.pendingHandoffs,
              href: "/radar",
            },
          ].map((k) => (
            <Link to={k.href} key={k.label}>
              <Card>
                <CardContent className="py-6">
                  <p className="text-sm text-muted-foreground">{k.label}</p>
                  <p className="mt-3 text-4xl font-semibold tabular-nums">
                    {k.value}
                  </p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
