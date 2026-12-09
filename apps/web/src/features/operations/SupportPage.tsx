import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, ExternalLink, Info, Loader2, Plus, Search, SearchX } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/app/PageHeader';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import type { Ticket } from '@/data/schema';
import { dateLabel } from '@/domain/dates';
import { filterFaqs, ticketCategories, ticketStatuses } from '@/domain/operations';
import { useCanEdit, useCreateTicket, useTickets, useUpdateTicket } from './data';

const statusVariant = { Aberto: 'warning', 'Em atendimento': 'info', Resolvido: 'success' } as const;
export const TicketStatusBadge = ({ status }: { status: string }) => (
  <Badge variant={statusVariant[status as keyof typeof statusVariant] ?? 'muted'}>{status}</Badge>
);

function NewTicketDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const create = useCreateTicket();
  const [title, setTitle] = useState('');
  const [requester, setRequester] = useState('');
  const [category, setCategory] = useState<string>('Cadastro');
  useEffect(() => {
    if (open) {
      setTitle('');
      setRequester('');
      setCategory('Cadastro');
      create.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate(
      { title, requester, category },
      {
        onSuccess: () => {
          toast.success('Informações salvas. Histórico atualizado.');
          onOpenChange(false);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Registrar uma dúvida</DialogTitle>
            <DialogDescription>Centralize perguntas e acompanhe cada resposta.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="ticket-title">Assunto *</Label>
            <Input id="ticket-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ticket-requester">Nome de quem solicita *</Label>
            <Input id="ticket-requester" value={requester} onChange={(e) => setRequester(e.target.value)} maxLength={100} required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ticket-category">Categoria</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger id="ticket-category" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ticketCategories.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {create.error && (
            <Alert variant="destructive">
              <AlertDescription>{create.error.message}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending && <Loader2 className="animate-spin" aria-hidden />} Registrar dúvida
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TicketDialog({ ticket, onOpenChange, canEdit }: { ticket?: Ticket; onOpenChange: (open: boolean) => void; canEdit: boolean }) {
  const update = useUpdateTicket();
  const [status, setStatus] = useState('Aberto');
  const [answer, setAnswer] = useState('');
  useEffect(() => {
    if (ticket) {
      setStatus(ticket.status);
      setAnswer(ticket.answer ?? '');
      update.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticket?.id]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ticket) return;
    update.mutate(
      { id: ticket.id, status, answer },
      {
        onSuccess: () => {
          toast.success('Informações salvas. Histórico atualizado.');
          onOpenChange(false);
        },
      },
    );
  };

  return (
    <Dialog open={!!ticket} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {ticket && (
          <form onSubmit={submit} noValidate className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Acompanhar atendimento</DialogTitle>
              <DialogDescription>
                {ticket.title} · {ticket.requester} · {ticket.category} · {dateLabel(ticket.createdAt)}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-2">
              <Label htmlFor="ticket-status">Situação</Label>
              <Select value={status} onValueChange={setStatus} disabled={!canEdit}>
                <SelectTrigger id="ticket-status" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ticketStatuses.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="ticket-answer">Orientação / resposta</Label>
              <Textarea id="ticket-answer" rows={5} maxLength={3000} value={answer} onChange={(e) => setAnswer(e.target.value)} readOnly={!canEdit} />
            </div>
            <Alert>
              <Info aria-hidden />
              <AlertDescription>A resposta fica registrada no Conecta. Não há envio automático de notificação ao solicitante.</AlertDescription>
            </Alert>
            {update.error && (
              <Alert variant="destructive">
                <AlertDescription>{update.error.message}</AlertDescription>
              </Alert>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Fechar
              </Button>
              {canEdit && (
                <Button type="submit" disabled={update.isPending}>
                  {update.isPending && <Loader2 className="animate-spin" aria-hidden />} Atualizar atendimento
                </Button>
              )}
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function SupportPage() {
  const tickets = useTickets();
  const canEdit = useCanEdit();
  const [query, setQuery] = useState('');
  const [newOpen, setNewOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string>();
  const list = tickets.status === 'ok' ? tickets.data : [];
  const selected = list.find((t) => t.id === selectedId);
  const faq = filterFaqs(query);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="OPERAÇÃO ACADÊMICA"
        title="Central de atendimento"
        description="Pesquise orientações, registre dúvidas e acompanhe os atendimentos."
        actions={
          canEdit && (
            <Button onClick={() => setNewOpen(true)}>
              <Plus aria-hidden /> Registrar dúvida
            </Button>
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <section aria-labelledby="faq-title" className="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="faq-title" className="text-xl font-semibold">
              Orientações
            </h2>
            <span className="text-xs text-muted-foreground">Confirme as regras com o seu campus</span>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="O que você precisa saber?" aria-label="Pesquisar orientações" className="pl-9" />
          </div>
          {faq.length ? (
            <div className="divide-y rounded-lg border">
              {faq.map((f) => (
                <details key={f.question} className="group px-4 py-3 [&_summary::-webkit-details-marker]:hidden">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                    {f.question}
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
                  </summary>
                  <p className="pt-2 text-sm text-muted-foreground">
                    {f.answer}{' '}
                    {f.category === 'Institucional' && (
                      <a className="inline-flex items-center gap-1 text-primary underline" href="https://upe.br/documentos-institucionais-upe/" target="_blank" rel="noopener noreferrer">
                        Consultar documentos da UPE <ExternalLink className="size-3" aria-hidden />
                      </a>
                    )}
                  </p>
                </details>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 py-8 text-center">
              <SearchX className="size-8 text-muted-foreground" aria-hidden />
              <p className="font-medium">Nenhuma orientação encontrada</p>
              <p className="text-sm text-muted-foreground">Registre uma dúvida para a equipe de atendimento.</p>
            </div>
          )}
        </section>

        <section aria-labelledby="tickets-title" className="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
          <div>
            <h2 id="tickets-title" className="text-xl font-semibold">
              Atendimentos
            </h2>
            <p className="text-sm text-muted-foreground">Dúvidas com contexto e acompanhamento.</p>
          </div>
          {tickets.status === 'loading' ? (
            <Skeleton className="h-32 w-full" />
          ) : tickets.status === 'error' ? (
            <Alert variant="destructive">
              <AlertDescription>{tickets.message}</AlertDescription>
            </Alert>
          ) : list.length ? (
            <ul className="divide-y">
              {list.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-medium break-words">{t.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {t.requester} · {t.category}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <TicketStatusBadge status={t.status} />
                    <Button variant="outline" size="sm" onClick={() => setSelectedId(t.id)} aria-label={`Acompanhar: ${t.title}`}>
                      Acompanhar
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-muted-foreground">Tudo em dia. Nenhuma dúvida registrada.</p>
          )}
        </section>
      </div>
      <NewTicketDialog open={newOpen} onOpenChange={setNewOpen} />
      <TicketDialog ticket={selected} canEdit={canEdit} onOpenChange={(o) => !o && setSelectedId(undefined)} />
    </div>
  );
}
