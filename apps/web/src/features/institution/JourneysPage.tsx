import { Link } from "react-router";
import { ArrowRight, Route } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/app/PageHeader";
import { personStages } from "@/data/schema";
import { campaignTemplates } from "@/domain/campaigns";
import { useInstitutionRole } from "./ui";
export default function JourneysPage() {
  const { canEdit } = useInstitutionRole();
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="TRAJETÓRIAS QUE SE CONECTAM"
        title="Jornadas acadêmicas"
        description="Uma pessoa pode retornar, participar da extensão e manter o vínculo de egresso. Consulte as trajetórias sem substituir a ficha principal."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {personStages.map((stage, index) => (
          <Link
            className="rounded-xl border bg-card p-5 hover:shadow-md"
            to={`/comunidade?etapa=${encodeURIComponent(stage)}`}
            key={stage}
          >
            <span className="section-kicker">ETAPA 0{index + 1}</span>
            <Route className="my-4 size-6 text-primary" aria-hidden />
            <h2 className="font-semibold">{stage}</h2>
            <span className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-primary">
              Consultar comunidade
              <ArrowRight className="size-3" aria-hidden />
            </span>
          </Link>
        ))}
      </div>
      <section className="rounded-xl border bg-accent/40 p-6">
        <h2 className="text-xl font-semibold">
          A jornada também nasce da participação
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">
          Ao confirmar participação em um projeto, a regra de automação da
          unidade pode acrescentar um vínculo ativo de extensão. O evento e a
          ação ficam registrados, e o reprocessamento preserva um único vínculo.
        </p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/automacoes">Consultar regras e execuções</Link>
        </Button>
      </section>
      <h2 className="text-xl font-semibold">Modelos de relacionamento</h2>
      <div className="grid gap-4 md:grid-cols-2">
        {Object.entries(campaignTemplates).map(([key, t]) => (
          <Card key={key}>
            <CardContent className="space-y-3 pt-6">
              <h3 className="text-lg font-semibold">{t.title}</h3>
              <p className="text-sm font-medium">{t.subject}</p>
              <p className="line-clamp-5 whitespace-pre-wrap text-sm text-muted-foreground">
                {t.body}
              </p>
              {canEdit && (
                <Button asChild variant="outline">
                  <Link to={`/campanhas?modelo=${key}`}>
                    Usar modelo em um rascunho
                    <ArrowRight aria-hidden />
                  </Link>
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
