import { motion, useReducedMotion, type Variants } from 'motion/react';
import { CalendarClock, ExternalLink, Gift, Inbox, Info, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useConectaState } from '@/data/useConectaState';
import { overdueTasks } from '@/domain/people';
import { communitySignals, type Signal } from '@/domain/signals';

const legacyUrl = '/';

const signalIcon = { tasks: CalendarClock, people: Users, gift: Gift, notices: Inbox } as const;
const signalAccent: Record<Signal['tone'], string> = {
  red: 'border-l-destructive',
  blue: 'border-l-primary',
  mint: 'border-l-success',
  violet: 'border-l-chart-2',
};

/** Indicadores e sinais de cuidado calculados sobre os dados compartilhados com o app atual. */
export function SignalsOverview() {
  const result = useConectaState();
  const reduce = useReducedMotion();

  if (result.status !== 'ok') {
    const message =
      result.status === 'empty'
        ? 'Ainda não há dados neste navegador. Abra o app atual uma vez para que ele crie os dados de exemplo.'
        : result.reason;
    return (
      <Card>
        <CardHeader>
          <CardTitle>Dados compartilhados indisponíveis</CardTitle>
          <CardDescription>{message}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <a href={legacyUrl}>
              Abrir o app atual <ExternalLink />
            </a>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { state } = result;
  const signals = communitySignals(state);
  const stats = [
    ['Pessoas', state.people.length],
    ['Processos em aberto', state.tasks.filter((t) => t.status !== 'Concluído').length],
    ['Prazos vencidos', overdueTasks(state.tasks).length],
    ['Sinais de cuidado', signals.length],
  ] as const;

  const list: Variants = { show: { transition: { staggerChildren: reduce ? 0 : 0.04 } } };
  const item: Variants = {
    hidden: reduce ? { opacity: 0 } : { opacity: 0, y: 8 },
    show: { opacity: 1, y: 0, transition: { duration: 0.2, ease: [0.2, 0, 0, 1] } },
  };

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map(([label, value]) => (
          // dt/dd precisam ser filhos diretos do div dentro do dl (exigência de acessibilidade).
          <div key={label} className="rounded-xl border bg-card p-4 shadow-sm">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-display text-3xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <motion.ul variants={list} initial="hidden" animate="show" className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {signals.slice(0, 6).map((signal) => {
          const Icon = signalIcon[signal.icon];
          return (
            <motion.li key={signal.key} variants={item}>
              <Card className={`h-full gap-2 border-l-4 py-4 ${signalAccent[signal.tone]}`}>
                <CardHeader className="px-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground">
                      <Icon className="size-4" aria-hidden />
                      {signal.label}
                    </span>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Por que este sinal: ${signal.title}`}>
                          <Info />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="text-sm">{signal.reason}</PopoverContent>
                    </Popover>
                  </div>
                  <CardTitle className="text-base">{signal.title}</CardTitle>
                  <CardDescription>{signal.context}</CardDescription>
                </CardHeader>
              </Card>
            </motion.li>
          );
        })}
      </motion.ul>
      <p className="text-xs text-muted-foreground">
        Lido de localStorage, o mesmo armazenamento do app atual. Alterações feitas lá aparecem aqui sem recarregar.
      </p>
    </div>
  );
}
