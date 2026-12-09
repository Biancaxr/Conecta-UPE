import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { CalendarDays, Plus, User } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/app/PageHeader';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { shortDate, today } from '@/domain/dates';
import { taskStatuses } from '@/domain/operations';
import { useCanEdit, useChangeTaskStatus, useTasks, type TaskRow } from './data';
import { TaskFormDialog } from './TaskFormDialog';

const columnAccent: Record<string, string> = { 'A fazer': 'bg-warning', 'Em andamento': 'bg-chart-2', Concluído: 'bg-success' };
const priorityVariant = { Alta: 'danger', Média: 'warning', Baixa: 'muted' } as const;

function TaskCard({ task, onEdit, canEdit }: { task: TaskRow; onEdit: () => void; canEdit: boolean }) {
  const change = useChangeTaskStatus();
  const reduce = useReducedMotion();
  const late = task.status !== 'Concluído' && !!task.due && task.due < today();
  return (
    <motion.article
      layout={!reduce}
      layoutId={reduce ? undefined : `task-${task.id}`}
      transition={{ type: 'spring', stiffness: 500, damping: 40 }}
      className="space-y-3 rounded-xl border bg-card p-4 shadow-sm"
    >
      <Badge variant={priorityVariant[task.priority as keyof typeof priorityVariant] ?? 'muted'}>{task.priority} prioridade</Badge>
      <h3 className="text-base leading-snug font-semibold">
        <button type="button" onClick={onEdit} className="text-left hover:underline focus-visible:underline focus-visible:outline-none" disabled={!canEdit}>
          {task.title}
        </button>
      </h3>
      {task.description && <p className="line-clamp-3 text-sm text-muted-foreground">{task.description}</p>}
      <div className="space-y-1 text-sm text-muted-foreground">
        {task.personId && (
          <p className="flex items-center gap-2">
            <User className="size-4" aria-hidden />
            <Link className="hover:underline" to={`/comunidade?pessoa=${encodeURIComponent(task.personId)}`}>
              {task.personName || 'Pessoa não encontrada'}
            </Link>
          </p>
        )}
        <p className="flex items-center gap-2">
          <CalendarDays className="size-4" aria-hidden />
          {shortDate(task.due)}
          {late && <Badge variant="danger">Atrasado</Badge>}
        </p>
      </div>
      <div className="flex items-center justify-between gap-2 border-t pt-3">
        <span className="truncate text-xs text-muted-foreground">{task.owner}</span>
        <Select
          value={task.status}
          disabled={!canEdit || change.isPending}
          // mutateAsync: o card muda de coluna (é recriado), e os callbacks de mutate() seriam descartados.
          onValueChange={(status) =>
            change
              .mutateAsync({ id: task.id, status })
              .then(() => toast.success('Etapa atualizada e registrada no histórico.'))
              .catch((e: Error) => toast.error(e.message))
          }
        >
          <SelectTrigger size="sm" className="w-auto min-w-36" aria-label={`Etapa de ${task.title}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {taskStatuses.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </motion.article>
  );
}

export default function TasksPage() {
  const tasks = useTasks();
  const canEdit = useCanEdit();
  const [params, setParams] = useSearchParams();
  const [dialog, setDialog] = useState<{ open: boolean; task?: TaskRow; personId?: string }>({ open: false });

  // ?criar=1&vinculo=<id> (perfil da pessoa) e ?processo=<id> (sinais de cuidado) abrem o formulário.
  // Nomes próprios desta tela: durante a transição, a tela anterior ainda lê o endereço.
  useEffect(() => {
    if (tasks.status !== 'ok') return;
    const taskId = params.get('processo');
    if (params.get('criar') === '1') setDialog({ open: true, personId: params.get('vinculo') ?? undefined });
    else if (taskId) {
      const task = tasks.data.find((t) => t.id === taskId);
      if (task) setDialog({ open: true, task });
    } else return;
    setParams({}, { replace: true });
  }, [params, tasks, setParams]);

  const list = tasks.status === 'ok' ? tasks.data : [];
  const open = list.filter((t) => t.status !== 'Concluído').length;
  const late = list.filter((t) => t.status !== 'Concluído' && t.due && t.due < today()).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="OPERAÇÃO ACADÊMICA"
        title="Processos e tarefas"
        description="Distribua responsabilidades, acompanhe prazos e registre cada etapa."
        actions={
          canEdit && (
            <Button onClick={() => setDialog({ open: true })} disabled={tasks.status !== 'ok'}>
              <Plus aria-hidden /> Novo processo
            </Button>
          )
        }
      />
      {tasks.status === 'error' ? (
        <Alert variant="destructive">
          <AlertDescription>{tasks.message}</AlertDescription>
        </Alert>
      ) : (
        <>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {open} processos em aberto · {late} com prazo vencido
          </p>
          <LayoutGroup>
            <div className="grid gap-4 md:grid-cols-3">
              {taskStatuses.map((status) => {
                const column = list.filter((t) => t.status === status);
                return (
                  <section key={status} aria-labelledby={`col-${status}`} className="space-y-3 rounded-xl bg-muted/60 p-3">
                    <h2 id={`col-${status}`} className="flex items-center justify-between px-1 text-sm font-semibold">
                      <span className="flex items-center gap-2">
                        <span className={`size-2.5 rounded-full ${columnAccent[status]}`} aria-hidden />
                        {status}
                      </span>
                      <span className="rounded-md bg-background px-2 text-xs text-muted-foreground" aria-label={`${column.length} processos`}>
                        {column.length}
                      </span>
                    </h2>
                    {tasks.status === 'loading' ? (
                      <Skeleton className="h-32 w-full" />
                    ) : column.length ? (
                      column.map((task) => <TaskCard key={task.id} task={task} canEdit={canEdit} onEdit={() => setDialog({ open: true, task })} />)
                    ) : (
                      <p className="px-1 py-4 text-sm text-muted-foreground">Nenhum processo nesta etapa.</p>
                    )}
                  </section>
                );
              })}
            </div>
          </LayoutGroup>
        </>
      )}
      <TaskFormDialog open={dialog.open} onOpenChange={(o) => setDialog((d) => ({ ...d, open: o }))} task={dialog.task} personId={dialog.personId} />
    </div>
  );
}
