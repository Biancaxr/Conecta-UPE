import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { motion, useReducedMotion } from 'motion/react';
import { CalendarPlus, ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/app/PageHeader';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import type { CalendarEvent } from '@/data/schema';
import { calendarCategories, monthBounds, type CalendarCategory, type CalendarItem } from '@/domain/calendar';
import { dateLabel, today, toIsoDate } from '@/domain/dates';
import { toIcs } from '@/domain/export';
import { downloadText } from '@/lib/download';
import { cn } from '@/lib/utils';
import { useCalendar, useCanEdit } from './data';
import { EventDetailDialog, EventFormDialog } from './EventDialogs';

/** Cores das categorias (tokens --chart-*). */
const categoryDot: Record<CalendarCategory, string> = {
  Processos: 'bg-chart-1',
  Campanhas: 'bg-chart-2',
  Aniversários: 'bg-chart-3',
  'Tempo de vínculo': 'bg-chart-4',
  Eventos: 'bg-chart-5',
};
const weekdays = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
/** "Dezembro de 2026" (só a primeira letra maiúscula). */
const monthLabel = (month: string) => {
  const label = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(new Date(`${month}-15T12:00:00`));
  return label.charAt(0).toUpperCase() + label.slice(1);
};

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return toIsoDate(new Date(y, m - 1 + delta, 1, 12)).slice(0, 7);
}

/** Dias exibidos na grade: semanas completas cobrindo o mês. */
function gridDays(month: string) {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const first = new Date(y, m - 1, 1, 12);
  const start = new Date(first);
  start.setDate(1 - first.getDay());
  const last = new Date(y, m, 0, 12);
  const days: string[] = [];
  for (const d = new Date(start); d <= last || d.getDay() !== 0; d.setDate(d.getDate() + 1)) days.push(toIsoDate(d));
  return days;
}

function groupByDay(items: CalendarItem[]): Array<[string, CalendarItem[]]> {
  const map = new Map<string, CalendarItem[]>();
  for (const item of items) map.set(item.date, [...(map.get(item.date) ?? []), item]);
  return [...map];
}

function ItemButton({ item, onOpen, compact }: { item: CalendarItem; onOpen: (item: CalendarItem) => void; compact?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className={cn(
        'flex w-full min-w-0 items-start gap-2 rounded-md text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring',
        compact ? 'px-1 py-0.5 text-xs' : 'p-2 text-sm',
        item.completed && 'opacity-60',
      )}
    >
      <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', categoryDot[item.category])} aria-hidden />
      <span className="min-w-0">
        <span className={cn('block', compact ? 'truncate' : 'font-medium break-words', item.completed && 'line-through')}>
          {item.time ? `${item.time} ` : ''}
          {item.title}
        </span>
        {!compact && <span className="block text-xs text-muted-foreground">{item.detail}</span>}
        <span className="sr-only"> ({item.category})</span>
      </span>
    </button>
  );
}

export default function CalendarPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const canEdit = useCanEdit();
  const reduce = useReducedMotion();
  const month = /^\d{4}-\d{2}$/.test(params.get('mes') ?? '') ? params.get('mes')! : today().slice(0, 7);
  const selected = /^\d{4}-\d{2}-\d{2}$/.test(params.get('dia') ?? '') ? params.get('dia')! : month === today().slice(0, 7) ? today() : `${month}-01`;
  const [type, setType] = useState<CalendarCategory | 'Todos'>('Todos');
  const [completed, setCompleted] = useState(false);
  const [form, setForm] = useState<{ open: boolean; event?: CalendarEvent; date: string }>({ open: false, date: selected });
  const [detail, setDetail] = useState<CalendarEvent>();

  const days = useMemo(() => gridDays(month), [month]);
  // A grade mostra dias dos meses vizinhos; busca o intervalo inteiro.
  const calendar = useCalendar(days[0]!, days[days.length - 1]!, { type, completed });
  const items = calendar.status === 'ok' ? calendar.data.items : [];
  const byDay = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const item of items) map.set(item.date, [...(map.get(item.date) ?? []), item]);
    return map;
  }, [items]);
  const { start, end } = monthBounds(month);
  const monthItems = items.filter((i) => i.date >= start && i.date <= end);

  const go = (nextMonth: string, day?: string) => setParams({ mes: nextMonth, ...(day ? { dia: day } : {}) }, { replace: true });
  const selectDay = (day: string) => go(day.slice(0, 7), day);

  const open = (item: CalendarItem) => {
    if (item.action === 'calendar-detail') {
      const event = calendar.status === 'ok' ? calendar.data.events.find((e) => e.id === item.id) : undefined;
      if (event) setDetail(event);
    } else if (item.action === 'task-edit') navigate(`/processos?processo=${encodeURIComponent(item.id)}`);
    else if (item.action === 'person') navigate(`/comunidade?pessoa=${encodeURIComponent(item.id)}`);
    else navigate(`/campanhas?campanha=${encodeURIComponent(item.id)}`);
  };

  const exportIcs = () => {
    if (!monthItems.length) return void toast.error('Não há atividades no mês e nos filtros selecionados.');
    downloadText(`upe-agenda-${month}.ics`, toIcs(monthItems), 'text/calendar;charset=utf-8');
    toast.success('Agenda exportada para importar em outros calendários.');
  };

  const dayItems = byDay.get(selected) ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="OPERAÇÃO ACADÊMICA"
        title="Calendário acadêmico"
        description="Prazos dos processos, aniversários, tempo de vínculo e eventos da equipe, lidos diretamente dos registros."
        actions={
          <>
            <Button variant="outline" onClick={exportIcs}>
              <Download aria-hidden /> Exportar .ics
            </Button>
            {canEdit && (
              <Button onClick={() => setForm({ open: true, date: selected })}>
                <CalendarPlus aria-hidden /> Novo evento
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" onClick={() => go(shiftMonth(month, -1))} aria-label="Mês anterior">
            <ChevronLeft aria-hidden />
          </Button>
          <Button variant="outline" size="icon" onClick={() => go(shiftMonth(month, 1))} aria-label="Próximo mês">
            <ChevronRight aria-hidden />
          </Button>
          <Button variant="ghost" onClick={() => selectDay(today())}>
            Hoje
          </Button>
        </div>
        <h2 className="text-xl font-semibold" aria-live="polite">
          {monthLabel(month)}
        </h2>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <Select value={type} onValueChange={(v) => setType(v as CalendarCategory | 'Todos')}>
            <SelectTrigger className="w-48" aria-label="Filtrar categoria">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Todos">Todas as categorias</SelectItem>
              {calendarCategories.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex items-center gap-2">
            <Checkbox id="cal-completed" checked={completed} onCheckedChange={(v) => setCompleted(v === true)} />
            <Label htmlFor="cal-completed" className="font-normal">
              Mostrar concluídos
            </Label>
          </div>
        </div>
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Legenda">
        {calendarCategories.map((c) => (
          <li key={c} className="flex items-center gap-1.5">
            <span className={cn('size-2 rounded-full', categoryDot[c])} aria-hidden /> {c}
          </li>
        ))}
      </ul>

      {calendar.status === 'error' ? (
        <Alert variant="destructive">
          <AlertDescription>{calendar.message}</AlertDescription>
        </Alert>
      ) : calendar.status === 'loading' ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          {/* Grade do mês (a partir de 768px). */}
          <section className="hidden overflow-hidden rounded-xl border bg-card shadow-sm md:block" aria-label={`Mês de ${monthLabel(month)}`}>
            <div className="grid grid-cols-7 border-b bg-muted/50 text-center text-xs font-semibold text-muted-foreground uppercase">
              {weekdays.map((d) => (
                <div key={d} className="py-2">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {days.map((day) => {
                const list = byDay.get(day) ?? [];
                const outside = day.slice(0, 7) !== month;
                const isSelected = day === selected;
                return (
                  <div key={day} className={cn('min-h-28 border-r border-b p-1.5 [&:nth-child(7n)]:border-r-0', outside && 'bg-muted/40')}>
                    <button
                      type="button"
                      onClick={() => selectDay(day)}
                      aria-pressed={isSelected}
                      className={cn(
                        'mb-1 grid size-7 place-items-center rounded-full text-xs font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring',
                        outside && 'text-muted-foreground',
                        day === today() && 'bg-primary text-primary-foreground hover:bg-primary/90',
                        isSelected && day !== today() && 'ring-2 ring-primary',
                      )}
                    >
                      {Number(day.slice(8))}
                      <span className="sr-only">
                        , {dateLabel(day)}, {list.length} atividade(s)
                      </span>
                    </button>
                    <div className="space-y-0.5">
                      {list.slice(0, 3).map((item) => (
                        <ItemButton key={item.key} item={item} onOpen={open} compact />
                      ))}
                      {list.length > 3 && (
                        <button type="button" onClick={() => selectDay(day)} className="px-1 text-xs text-muted-foreground hover:underline">
                          +{list.length - 3} mais
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Agenda do dia selecionado (computador) e lista do mês (celular). */}
          <aside className="space-y-4">
            <section className="hidden rounded-xl border bg-card p-4 shadow-sm md:block" aria-labelledby="day-title">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 id="day-title" className="font-semibold">
                  {dateLabel(selected)}
                </h2>
                {canEdit && (
                  <Button variant="ghost" size="sm" onClick={() => setForm({ open: true, date: selected })} aria-label="Cadastrar evento nesta data">
                    <CalendarPlus aria-hidden />
                  </Button>
                )}
              </div>
              <motion.div key={selected} initial={reduce ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.15 }}>
                {dayItems.length ? (
                  dayItems.map((item) => <ItemButton key={item.key} item={item} onOpen={open} />)
                ) : (
                  <p className="py-4 text-sm text-muted-foreground">Nenhuma atividade neste dia.</p>
                )}
              </motion.div>
            </section>
            <section className="rounded-xl border bg-card p-4 shadow-sm md:hidden" aria-label="Agenda do mês">
              {monthItems.length ? (
                groupByDay(monthItems).map(([day, list]) => (
                  <div key={day} className="border-b py-2 last:border-0">
                    <h3 className={cn('text-sm font-semibold', day === today() && 'text-primary')}>{dateLabel(day)}</h3>
                    {list.map((item) => (
                      <ItemButton key={item.key} item={item} onOpen={open} />
                    ))}
                  </div>
                ))
              ) : (
                <p className="py-4 text-sm text-muted-foreground">Nenhuma atividade neste mês.</p>
              )}
            </section>
            <p className="text-xs text-muted-foreground">
              Datas de processos e campanhas vêm dos próprios registros. Para outros calendários, use “Exportar .ics”; não há sincronização automática.{' '}
              <Link to="/processos" className="underline">
                Ver processos
              </Link>
            </p>
          </aside>
        </div>
      )}

      <EventFormDialog
        open={form.open}
        event={form.event}
        date={form.date}
        onOpenChange={(o) => setForm((f) => ({ ...f, open: o }))}
        onSaved={(date) => selectDay(date)}
      />
      <EventDetailDialog
        event={detail}
        canEdit={canEdit}
        onOpenChange={(o) => !o && setDetail(undefined)}
        onEdit={(event) => {
          setDetail(undefined);
          setForm({ open: true, event, date: event.date });
        }}
      />
    </div>
  );
}
