import { useEffect, useState, type FormEvent } from 'react';
import { Building2, Loader2, Pencil, Plus, Send } from 'lucide-react';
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
import { personTypes } from '@/data/schema';
import { useDataSource } from '@/data/source';
import { useConectaState } from '@/data/useConectaState';
import { dateLabel } from '@/domain/dates';
import { noticesFor } from '@/domain/operations';
import { useSession } from '@/features/auth/session';
import { useCanEdit, useNotices, usePublishNotice, useSaveNotice, type NoticeRow } from './data';

const scopes = ['Todos', ...personTypes];

function NoticeDialog({ open, notice, onOpenChange }: { open: boolean; notice?: NoticeRow; onOpenChange: (open: boolean) => void }) {
  const save = useSaveNotice();
  const source = useDataSource();
  const [title, setTitle] = useState('');
  const [scope, setScope] = useState('Todos');
  const [body, setBody] = useState('');
  useEffect(() => {
    if (!open) return;
    setTitle(notice?.title ?? '');
    setScope(notice?.scope ?? 'Todos');
    setBody(notice?.body ?? '');
    save.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, notice?.id]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      { input: { title, scope, body }, id: notice?.id },
      {
        onSuccess: () => {
          toast.success(source === 'api' ? 'Comunicado salvo como rascunho.' : 'Informações salvas. Histórico atualizado.');
          onOpenChange(false);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{notice ? 'Editar comunicado' : 'Criar comunicado'}</DialogTitle>
            <DialogDescription>Organize a informação antes de compartilhar com a comunidade.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="notice-title">Título *</Label>
            <Input id="notice-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="notice-scope">Público</Label>
            <Select value={scope} onValueChange={setScope}>
              <SelectTrigger id="notice-scope" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {scopes.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s === 'Todos' ? 'Toda a comunidade' : s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="notice-body">Conteúdo *</Label>
            <Textarea id="notice-body" rows={6} maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} required />
          </div>
          {source === 'api' && (
            <p className="text-sm text-muted-foreground">O comunicado fica como rascunho até um administrador publicar.</p>
          )}
          {save.error && (
            <Alert variant="destructive">
              <AlertDescription>{save.error.message}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <Loader2 className="animate-spin" aria-hidden />} {source === 'api' ? 'Salvar rascunho' : 'Salvar no mural'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function NoticesPage() {
  const notices = useNotices();
  const canEdit = useCanEdit();
  const session = useSession();
  const state = useConectaState();
  const publish = usePublishNotice();
  const isAdmin = session.data?.mode === 'authenticated' && session.data.user.role === 'admin';
  const unit = state.status === 'ok' ? state.state.settings.unit : 'Universidade de Pernambuco';
  const [scope, setScope] = useState('Todos');
  const [dialog, setDialog] = useState<{ open: boolean; notice?: NoticeRow }>({ open: false });
  const list = notices.status === 'ok' ? noticesFor(notices.data, scope) : [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="CANAL UPE"
        title="Comunicados institucionais"
        description="Organize avisos institucionais e direcione informações por público."
        actions={
          canEdit && (
            <Button onClick={() => setDialog({ open: true })}>
              <Plus aria-hidden /> Novo comunicado
            </Button>
          )
        }
      />
      <div className="flex flex-wrap items-center gap-3">
        <Select value={scope} onValueChange={setScope}>
          <SelectTrigger className="w-full sm:w-56" aria-label="Filtrar comunicados por público">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {scopes.map((s) => (
              <SelectItem key={s} value={s}>
                {s === 'Todos' ? 'Todos os públicos' : s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {notices.status === 'loading' ? (
        <Skeleton className="h-40 w-full" />
      ) : notices.status === 'error' ? (
        <Alert variant="destructive">
          <AlertDescription>{notices.message}</AlertDescription>
        </Alert>
      ) : list.length ? (
        <div className="grid gap-4">
          {list.map((n) => (
            <article key={n.id} className="space-y-3 rounded-xl border bg-card p-5 shadow-sm" aria-labelledby={`notice-${n.id}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline">{n.scope === 'Todos' ? 'Toda a comunidade' : n.scope}</Badge>
                  {n.status && <Badge variant={n.status === 'Publicado' ? 'success' : 'warning'}>{n.status}</Badge>}
                </div>
                <div className="flex gap-2">
                  {isAdmin && n.status === 'Rascunho' && (
                    <Button
                      size="sm"
                      onClick={() =>
                        publish.mutate(n.id, { onSuccess: () => toast.success('Comunicado publicado.'), onError: (e) => toast.error(e.message) })
                      }
                      disabled={publish.isPending}
                      aria-label={`Publicar ${n.title}`}
                    >
                      <Send aria-hidden /> Publicar
                    </Button>
                  )}
                  {canEdit && (
                    <Button variant="outline" size="sm" onClick={() => setDialog({ open: true, notice: n })} aria-label={`Editar ${n.title}`}>
                      <Pencil aria-hidden /> Editar
                    </Button>
                  )}
                </div>
              </div>
              <h2 id={`notice-${n.id}`} className="text-xl font-semibold break-words">
                {n.title}
              </h2>
              <p className="text-sm whitespace-pre-wrap text-muted-foreground">{n.body}</p>
              <div className="flex flex-wrap justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Building2 className="size-4" aria-hidden /> {n.author || unit}
                </span>
                <span>{dateLabel(n.publishedAt || n.createdAt)}</span>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="rounded-xl border bg-card py-12 text-center text-muted-foreground">Nenhum comunicado para este público.</p>
      )}
      <NoticeDialog open={dialog.open} notice={dialog.notice} onOpenChange={(o) => setDialog((d) => ({ ...d, open: o }))} />
    </div>
  );
}
