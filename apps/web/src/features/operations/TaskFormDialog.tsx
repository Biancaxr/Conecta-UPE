import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { dayOffset } from '@/domain/dates';
import { taskGroups, taskPriorities, taskStatuses, type TaskInput } from '@/domain/operations';
import { useAllPeople, useSaveTask, useTeamOptions, type TaskRow } from './data';

const NO_PERSON = '__none__';

const schema = z.object({
  title: z.string().trim().min(1, 'Informe o título do processo.').max(120, 'Use até 120 caracteres.'),
  /** "user:<id>" para pessoa da equipe ou "group:<setor>". */
  assignee: z.string().min(1, 'Escolha o responsável.'),
  due: z.string().min(1, 'Informe o prazo.'),
  priority: z.enum(taskPriorities),
  status: z.enum(taskStatuses),
  personId: z.string(),
  description: z.string().max(2000, 'Use até 2.000 caracteres.'),
});
type Values = z.infer<typeof schema>;

export function TaskFormDialog({
  open,
  onOpenChange,
  task,
  personId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: TaskRow;
  /** Pessoa já vinculada (botão "Criar processo" no perfil da pessoa). */
  personId?: string;
}) {
  const save = useSaveTask();
  const team = useTeamOptions();
  const people = useAllPeople();
  const form = useForm<Values>({ resolver: zodResolver(schema) });

  // Responsável antigo que não é mais da equipe ativa continua aparecendo como opção.
  const groups: string[] = [...taskGroups];
  if (task && !task.ownerId && task.owner && !groups.includes(task.owner)) groups.push(task.owner);
  const teamOptions = [...team];
  if (task?.ownerId && !team.some((u) => u.id === task.ownerId)) teamOptions.push({ id: task.ownerId, name: `${task.owner} (inativo)` });

  useEffect(() => {
    if (!open) return;
    form.reset({
      title: task?.title ?? '',
      assignee: task?.ownerId ? `user:${task.ownerId}` : `group:${task?.owner || 'Equipe de RH'}`,
      due: task?.due ?? dayOffset(1),
      priority: (taskPriorities as readonly string[]).includes(task?.priority ?? '') ? (task!.priority as Values['priority']) : 'Média',
      status: (taskStatuses as readonly string[]).includes(task?.status ?? '') ? (task!.status as Values['status']) : 'A fazer',
      personId: task?.personId || personId || NO_PERSON,
      description: task?.description ?? '',
    });
    save.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task?.id, personId]);

  const submit = form.handleSubmit((v) => {
    const user = v.assignee.startsWith('user:') ? teamOptions.find((u) => u.id === v.assignee.slice(5)) : undefined;
    const input: TaskInput = {
      title: v.title,
      owner: user ? user.name.replace(/ \(inativo\)$/, '') : v.assignee.slice(6),
      ownerId: user?.id ?? '',
      due: v.due,
      priority: v.priority,
      status: v.status,
      personId: v.personId === NO_PERSON ? '' : v.personId,
      description: v.description,
    };
    save.mutate(
      { input, id: task?.id },
      {
        onSuccess: () => {
          toast.success('Informações salvas. Histórico atualizado.');
          onOpenChange(false);
        },
      },
    );
  });

  const select = (name: 'priority' | 'status', label: string, options: readonly string[]) => (
    <FormField
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <Select value={field.value} onValueChange={field.onChange}>
            <FormControl>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o} value={o}>
                  {o}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormItem>
      )}
    />
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(92dvh,820px)] flex-col gap-0 p-0 sm:max-w-2xl">
        <DialogHeader className="border-b p-6">
          <DialogTitle>{task ? 'Editar processo' : 'Criar processo'}</DialogTitle>
          <DialogDescription>Defina o responsável, o prazo, a prioridade e as orientações de execução.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
            <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-6 sm:grid-cols-2">
              <FormField
                name="title"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Título *</FormLabel>
                    <FormControl>
                      <Input maxLength={120} autoComplete="off" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                name="assignee"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Responsável</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {!!teamOptions.length && (
                          <SelectGroup>
                            <SelectLabel>Responsáveis da equipe</SelectLabel>
                            {teamOptions.map((u) => (
                              <SelectItem key={u.id} value={`user:${u.id}`}>
                                {u.name}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        )}
                        <SelectGroup>
                          <SelectLabel>Setores</SelectLabel>
                          {groups.map((g) => (
                            <SelectItem key={g} value={`group:${g}`}>
                              {g}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                name="due"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Prazo *</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {select('priority', 'Prioridade', taskPriorities)}
              {select('status', 'Etapa', taskStatuses)}
              <FormField
                name="personId"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Pessoa relacionada</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={NO_PERSON}>Sem pessoa vinculada</SelectItem>
                        {people.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormItem>
                )}
              />
              <FormField
                name="description"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Descrição / orientações</FormLabel>
                    <FormControl>
                      <Textarea rows={4} maxLength={2000} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {save.error && (
                <Alert variant="destructive" className="sm:col-span-2">
                  <AlertDescription>{save.error.message}</AlertDescription>
                </Alert>
              )}
            </div>
            <DialogFooter className="border-t p-4 sm:px-6">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && <Loader2 className="animate-spin" aria-hidden />} Salvar processo
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
