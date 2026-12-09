import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type { CalendarEvent } from '@/data/schema';
import { dateLabel } from '@/domain/dates';
import { calendarEventRuleError, type CalendarEventInput } from '@/domain/operations';
import { useCurrentProfile } from '@/features/shell/useCurrentProfile';
import { useAllPeople, useDeleteEvent, useSaveEvent, useTeamOptions } from './data';

const NO_PERSON = '__none__';
const text = (v: unknown) => (typeof v === 'string' ? v : '');

export function EventFormDialog({
  open,
  onOpenChange,
  event,
  date,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event?: CalendarEvent;
  date: string;
  onSaved?: (date: string) => void;
}) {
  const save = useSaveEvent();
  const team = useTeamOptions();
  const people = useAllPeople();
  const profile = useCurrentProfile();
  const [values, setValues] = useState<CalendarEventInput>(() => blank(date));
  const [localError, setLocalError] = useState('');

  function blank(d: string): CalendarEventInput {
    return { title: '', date: d, owner: profile.name, ownerId: '', time: '', endTime: '', location: '', personId: '', description: '' };
  }

  useEffect(() => {
    if (!open) return;
    setValues(
      event
        ? {
            title: event.title,
            date: event.date,
            owner: text(event.owner),
            ownerId: text(event.ownerId),
            time: text(event.time),
            endTime: text(event.endTime),
            location: text(event.location),
            personId: text(event.personId),
            description: text(event.description),
          }
        : { ...blank(date), ownerId: team.find((u) => u.name === profile.name)?.id ?? '' },
    );
    setLocalError('');
    save.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, event?.id]);

  const set = (key: keyof CalendarEventInput) => (value: string) =>
    setValues((v) => {
      const next = { ...v, [key]: value };
      // Responsável digitado: vincula à pessoa da equipe quando o nome é único (como no app atual).
      if (key === 'owner') {
        const matches = team.filter((u) => u.name === value);
        next.ownerId = matches.length === 1 ? matches[0]!.id : '';
      }
      return next;
    });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const error = calendarEventRuleError(values);
    if (error) return setLocalError(error);
    setLocalError('');
    save.mutate(
      { input: values, id: event?.id },
      {
        onSuccess: () => {
          toast.success('Evento salvo no calendário.');
          onOpenChange(false);
          onSaved?.(values.date);
        },
      },
    );
  };

  const error = localError || save.error?.message;
  const field = (key: keyof CalendarEventInput, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="grid gap-2">
      <Label htmlFor={`event-${key}`}>{label}</Label>
      <Input id={`event-${key}`} value={values[key]} onChange={(e) => set(key)(e.target.value)} {...props} />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(92dvh,820px)] flex-col gap-0 p-0 sm:max-w-2xl">
        <DialogHeader className="border-b p-6">
          <DialogTitle>{event ? 'Editar evento' : 'Cadastrar evento'}</DialogTitle>
          <DialogDescription>Informe a data, o responsável e os detalhes do compromisso.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-6 sm:grid-cols-2">
            <div className="sm:col-span-2">{field('title', 'Título *', { maxLength: 140, autoComplete: 'off' })}</div>
            {field('date', 'Data *', { type: 'date', min: '1900-01-01', max: '2200-12-31' })}
            <div className="grid gap-2">
              <Label htmlFor="event-owner">Responsável *</Label>
              <Input id="event-owner" list="event-team" value={values.owner} onChange={(e) => set('owner')(e.target.value)} maxLength={100} />
              <datalist id="event-team">
                {team.map((u) => (
                  <option key={u.id} value={u.name}>
                    {u.detail}
                  </option>
                ))}
              </datalist>
            </div>
            {field('time', 'Horário de início', { type: 'time' })}
            {field('endTime', 'Horário de término', { type: 'time' })}
            <div className="sm:col-span-2">{field('location', 'Local ou link da reunião', { maxLength: 250 })}</div>
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="event-person">Pessoa relacionada</Label>
              <Select value={values.personId || NO_PERSON} onValueChange={(v) => set('personId')(v === NO_PERSON ? '' : v)}>
                <SelectTrigger id="event-person" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_PERSON}>Sem pessoa vinculada</SelectItem>
                  {people.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="event-description">Descrição</Label>
              <Textarea id="event-description" rows={4} maxLength={2000} value={values.description} onChange={(e) => set('description')(e.target.value)} />
              <p className="text-xs text-muted-foreground">Deixe os horários vazios para registrar um evento de dia inteiro.</p>
            </div>
            {error && (
              <Alert variant="destructive" className="sm:col-span-2">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
          </div>
          <DialogFooter className="border-t p-4 sm:px-6">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <Loader2 className="animate-spin" aria-hidden />} Salvar evento
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EventDetailDialog({
  event,
  onOpenChange,
  onEdit,
  canEdit,
}: {
  event?: CalendarEvent & { personName?: string };
  onOpenChange: (open: boolean) => void;
  onEdit: (event: CalendarEvent) => void;
  canEdit: boolean;
}) {
  const remove = useDeleteEvent();
  const people = useAllPeople();
  if (!event) return <Dialog open={false} onOpenChange={onOpenChange} />;
  const personName = event.personName || people.find((p) => p.id === event.personId)?.name;
  const rows: Array<[string, string]> = [
    ['Data', dateLabel(event.date)],
    ['Horário', event.time ? `${event.time}${event.endTime ? ` às ${event.endTime}` : ''}` : 'Dia inteiro'],
    ['Responsável', text(event.owner)],
    ['Local ou reunião', text(event.location) || 'Não informado'],
    ['Pessoa relacionada', personName || 'Não se aplica'],
  ];
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{event.title}</DialogTitle>
          <DialogDescription>Detalhes do evento</DialogDescription>
        </DialogHeader>
        <dl className="grid gap-3 sm:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="text-sm break-words">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm whitespace-pre-wrap text-muted-foreground">{text(event.description) || 'Sem descrição.'}</p>
        {canEdit && (
          <DialogFooter>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost">
                  <Trash2 aria-hidden /> Excluir evento
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Excluir “{event.title}”?</AlertDialogTitle>
                  <AlertDialogDescription>
                    {dateLabel(event.date)} · {text(event.owner)}. O evento sai da agenda; a exclusão fica registrada no histórico.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() =>
                      remove.mutate(event.id, {
                        onSuccess: () => {
                          toast.success('Evento excluído da agenda.');
                          onOpenChange(false);
                        },
                        onError: (e) => toast.error(e.message),
                      })
                    }
                  >
                    Confirmar exclusão
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <Button onClick={() => onEdit(event)}>
              <Pencil aria-hidden /> Editar evento
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
