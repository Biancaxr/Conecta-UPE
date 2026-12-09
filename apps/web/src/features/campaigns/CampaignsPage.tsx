import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useSearchParams,Link } from "react-router";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { personStages, personTypes } from "@/data/schema";
import { useDataSource } from "@/data/source";
import { useSession } from "@/features/auth/session";
import { apiJson } from "@/lib/api";
import { campaignTemplates } from "@/domain/campaigns";
import { useInstitution } from '@/features/institution/context';
import {
  useCampaignAction,
  useCampaigns,
  type CampaignInput,
  type CampaignRow,
  type RecipientPreview,
} from "./data";

const blank = (): CampaignInput => ({
  title: "",
  template: "general",
  scope: "Todos",
  stage: "Todas",
  course: "Todos",
  period: "",
  subject: "",
  body: "",
  channel: "E-mail",
});
const dateTime = (value?: string) =>
  value
    ? new Date(value).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })
    : "";

function CampaignSelect({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function CampaignForm({
  campaign,
  initialTemplate,
  onClose,
}: {
  campaign?: CampaignRow;
  initialTemplate?: keyof typeof campaignTemplates;
  onClose: () => void;
}) {
  const [form, setForm] = useState<CampaignInput>(() =>
    campaign
      ? {
          ...campaign,
          subject: campaign.subject ?? "",
          body: campaign.body ?? "",
          template: campaign.template ?? "general",
          period: campaign.period ?? "",
        }
      : initialTemplate ? {...blank(),...campaignTemplates[initialTemplate],template:initialTemplate,stage:initialTemplate==='alumni'?'Egresso':'Todas'} : blank(),
  );
  const action = useCampaignAction();
  const {unitId}=useInstitution();
  const preview = useMutation({
    mutationFn: () =>
      apiJson<{ items: RecipientPreview[]; total: number }>(
        "/v1/campaigns/preview",
        { method: "POST", body: form },
      ),
  });
  const field = (key: keyof CampaignInput, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    preview.reset();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    action.mutate(
      { id: campaign?.id, action: "save", input: {...form,unitId} },
      {
        onSuccess: () => {
          toast.success("Campanha salva como rascunho.");
          onClose();
        },
      },
    );
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>
              {campaign ? "Editar campanha" : "Criar campanha"}
            </DialogTitle>
            <DialogDescription>
              Prepare a mensagem e confira o público antes da aprovação.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="campaign-title">Nome da campanha</Label>
            <Input
              id="campaign-title"
              required
              maxLength={100}
              value={form.title}
              onChange={(e) => field("title", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <CampaignSelect
              id="campaign-template"
              label="Modelo de mensagem"
              value={form.template}
              options={Object.entries(campaignTemplates).map(([value, t]) => ({
                value,
                label: t.title,
              }))}
              onChange={(value) => {
                const key = value as keyof typeof campaignTemplates;
                setForm((f) => ({
                  ...f,
                  template: key,
                  subject: campaignTemplates[key].subject,
                  body: campaignTemplates[key].body,
                  stage: key === "alumni" ? "Egresso" : f.stage,
                }));
                preview.reset();
              }}
            />
            <p className="text-xs text-muted-foreground">
              Trocar o modelo substitui o assunto e a mensagem.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampaignSelect
              id="campaign-scope"
              label="Público"
              value={form.scope}
              options={["Todos", ...personTypes].map((value) => ({
                value,
                label: value,
              }))}
              onChange={(value) => field("scope", value)}
            />
            <CampaignSelect
              id="campaign-stage"
              label="Etapa da jornada"
              value={form.stage}
              options={["Todas", ...personStages].map((value) => ({
                value,
                label: value,
              }))}
              onChange={(value) => field("stage", value)}
            />
            <div className="grid gap-2">
              <Label htmlFor="campaign-course">Curso ou setor</Label>
              <Input
                id="campaign-course"
                maxLength={100}
                value={form.course}
                onChange={(e) => field("course", e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Use “Todos” para incluir qualquer curso ou setor.
              </p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="campaign-period">Período (opcional)</Label>
              <Input
                id="campaign-period"
                type="number"
                min={1}
                max={20}
                value={form.period}
                onChange={(e) => field("period", e.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="campaign-subject">Assunto</Label>
            <Input
              id="campaign-subject"
              required
              maxLength={180}
              value={form.subject}
              onChange={(e) => field("subject", e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="campaign-body">Mensagem</Label>
            <Textarea
              id="campaign-body"
              required
              rows={5}
              maxLength={5000}
              value={form.body}
              onChange={(e) => field("body", e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Use {"{{primeiro_nome}}"} para personalizar.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={preview.isPending}
            onClick={() => preview.mutate()}
          >
            Conferir destinatários
          </Button>
          {preview.data && (
            <div className="space-y-2 rounded-lg border p-3" role="status">
              <p className="font-medium">
                {preview.data.total} destinatário(s) elegível(is)
              </p>
              <p className="text-xs text-muted-foreground">
                Prévia de até 50 endereços únicos. A lista definitiva é
                registrada na aprovação.
              </p>
              {preview.data.items.map((p) => (
                <p className="break-words text-sm" key={p.id}>
                  {p.name} · {p.destination}
                </p>
              ))}
              {preview.data.items[0] && (
                <div className="border-t pt-2">
                  <p className="text-sm font-semibold">
                    {preview.data.items[0].subject}
                  </p>
                  <p className="whitespace-pre-wrap text-sm">
                    {preview.data.items[0].body}
                  </p>
                </div>
              )}
            </div>
          )}
          {(action.error || preview.error) && (
            <Alert variant="destructive">
              <AlertDescription>
                {(action.error || preview.error)?.message}
              </AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Fechar
            </Button>
            <Button disabled={action.isPending} type="submit">
              Salvar rascunho
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CampaignDetail({
  campaign,
  onClose,
  admin,
}: {
  campaign: CampaignRow;
  onClose: () => void;
  admin: boolean;
}) {
  const [scheduledAt, setScheduledAt] = useState("");
  const action = useCampaignAction();
  const recipients = useQuery({
    queryKey: ["campaign-recipients", campaign.id],
    queryFn: async () =>
      (
        await apiJson<{ items: RecipientPreview[] }>(
          `/v1/campaigns/${campaign.id}/recipients`,
        )
      ).items,
    refetchInterval: 3000,
  });
  const schedule = (event: FormEvent) => {
    event.preventDefault();
    action.mutate(
      {
        id: campaign.id,
        action: "schedule",
        scheduledAt: new Date(scheduledAt).toISOString(),
      },
      {
        onSuccess: () => {
          toast.success("Campanha aprovada e programada.");
          onClose();
        },
      },
    );
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{campaign.title}</DialogTitle>
          <DialogDescription>
            {campaign.status} · Caixa de saída interna, sem envio de e-mail.
          </DialogDescription>
        </DialogHeader>
        <p className="font-semibold">{campaign.subject}</p>
        <p className="whitespace-pre-wrap text-sm">{campaign.body}</p>
        {campaign.scheduledAt && (
          <p className="text-sm">
            Programada para {dateTime(campaign.scheduledAt)} (Brasília).
          </p>
        )}
        {admin && campaign.status === "Rascunho" && (
          <form
            onSubmit={schedule}
            className="grid gap-3 rounded-lg border p-4"
          >
            <Label htmlFor="campaign-scheduled-at">
              Data e horário da execução (horário deste dispositivo)
            </Label>
            <Input
              id="campaign-scheduled-at"
              required
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              A aprovação registra os destinatários e libera a geração das
              mensagens na caixa de saída.
            </p>
            <Button type="submit" disabled={action.isPending}>
              Aprovar e programar
            </Button>
          </form>
        )}
        {action.error && (
          <Alert variant="destructive">
            <AlertDescription>{action.error.message}</AlertDescription>
          </Alert>
        )}
        <div className="space-y-2">
          <h3 className="font-semibold">Destinatários registrados</h3>
          <p className="text-xs text-muted-foreground">
            Até 200 destinatários. “Gerada” significa registrada na caixa de
            saída; não enviada.
          </p>
          {recipients.isPending ? (
            <Skeleton className="h-20" />
          ) : recipients.error ? (
            <p role="alert">{recipients.error.message}</p>
          ) : !recipients.data?.length ? (
            <p className="text-sm text-muted-foreground">
              A lista será registrada na aprovação.
            </p>
          ) : (
            recipients.data.map((p) => (
              <details key={p.id} className="rounded-lg border p-3">
                <summary className="cursor-pointer break-words text-sm">
                  {p.name} · {p.destination} ·{" "}
                  {p.status === "generated"
                    ? "Gerada"
                    : p.status === "skipped"
                      ? "Ignorada"
                      : "Pendente"}
                </summary>
                <p className="mt-3 font-medium">{p.subject}</p>
                <p className="whitespace-pre-wrap text-sm">{p.body}</p>
              </details>
            ))
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function CampaignsPage() {
  const source = useDataSource(),
    session = useSession(),
    campaigns = useCampaigns(),
    action = useCampaignAction();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<CampaignRow | null | undefined>();
  const [initialTemplate,setInitialTemplate]=useState<keyof typeof campaignTemplates>();
  const [selected, setSelected] = useState<string>();
  const role =
    session.data?.mode === "authenticated" ? session.data.user.role : "viewer";
  const admin = role === "admin",
    canEdit = admin || role === "manager";
  useEffect(() => {
    const id = params.get("campanha");
    if (id) setSelected(id);
    const model=params.get('modelo');
    if(canEdit&&model&&Object.hasOwn(campaignTemplates,model)){setInitialTemplate(model as keyof typeof campaignTemplates);setEditing(null);const next=new URLSearchParams(params);next.delete('modelo');setParams(next,{replace:true});}
  }, [params]);
  const detail = campaigns.data?.find((c) => c.id === selected);
  const close = () => {
    setSelected(undefined);
    if (params.has("campanha")) setParams({}, { replace: true });
  };
  const execute = (c: CampaignRow, operation: "cancel" | "archive") =>
    action.mutate(
      { id: c.id, action: operation },
      {
        onSuccess: () =>
          toast.success(
            operation === "cancel"
              ? "Campanha cancelada."
              : "Campanha arquivada.",
          ),
      },
    );
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="RELACIONAMENTO"
        title="Campanhas"
        description="Prepare mensagens, confira o público e acompanhe a caixa de saída."
        actions={
          canEdit && (
            <Button onClick={() => setEditing(null)}>
              <Plus aria-hidden />
              Criar campanha
            </Button>
          )
        }
      />
      <Alert>
        <AlertDescription>
          Esta tela mantém a caixa de saída interna. Para segmentar por múltiplos vínculos, abra <Link className="underline" to="/avisos">Avisos por e-mail</Link>.
        </AlertDescription>
      </Alert>
      {source !== "api" ? (
        <p>
          Entre no ambiente institucional para gerenciar campanhas
          compartilhadas.
        </p>
      ) : campaigns.isPending ? (
        <Skeleton className="h-40" />
      ) : campaigns.error ? (
        <Alert variant="destructive">
          <AlertDescription>{campaigns.error.message}</AlertDescription>
        </Alert>
      ) : !campaigns.data?.length ? (
        <p className="rounded-xl border p-8 text-center text-muted-foreground">
          Nenhuma campanha cadastrada.
        </p>
      ) : (
        <ul className="space-y-3">
          {campaigns.data.map((c) => (
            <li key={c.id}>
              <Card>
                <CardContent className="space-y-3 pt-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-semibold">{c.title}</h2>
                    <Badge variant="muted">{c.status}</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {c.scope} · {c.stage} · {c.course}
                    {c.period ? ` · ${c.period}º período` : ""}
                  </p>
                  <p className="text-sm">
                    {c.recipientCount} destinatário(s) · {c.generatedCount}{" "}
                    mensagem(ns) gerada(s)
                    {c.scheduledAt
                      ? ` · ${dateTime(c.scheduledAt)} (Brasília)`
                      : ""}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => setSelected(c.id)}>
                      Ver campanha
                    </Button>
                    {canEdit && c.status === "Rascunho" && (
                      <Button variant="outline" onClick={() => setEditing(c)}>
                        Editar
                      </Button>
                    )}
                    {admin && ["Rascunho", "Programada"].includes(c.status) && (
                      <Button
                        variant="outline"
                        disabled={action.isPending}
                        onClick={() => execute(c, "cancel")}
                      >
                        Cancelar campanha
                      </Button>
                    )}
                    {canEdit &&
                      !["Programada", "Em processamento"].includes(
                        c.status,
                      ) && (
                        <Button
                          variant="outline"
                          disabled={action.isPending}
                          onClick={() => execute(c, "archive")}
                        >
                          Arquivar
                        </Button>
                      )}
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {action.error && (
        <Alert variant="destructive">
          <AlertDescription>{action.error.message}</AlertDescription>
        </Alert>
      )}
      {editing !== undefined && (
        <CampaignForm
          campaign={editing ?? undefined}
          initialTemplate={initialTemplate}
          onClose={() => {setEditing(undefined);setInitialTemplate(undefined);}}
        />
      )}
      {detail && (
        <CampaignDetail
          key={detail.id}
          campaign={detail}
          onClose={close}
          admin={admin}
        />
      )}
    </div>
  );
}
