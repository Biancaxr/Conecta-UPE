import { useMemo, useState } from 'react';
import { Info, Pencil, Plus, Search, SearchX, ShieldCheck, UserCheck, Users } from 'lucide-react';
import { toast } from 'sonner';
import { DataStatus } from '@/components/app/DataStatus';
import { PageHeader } from '@/components/app/PageHeader';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { teamRoles } from '@/data/schema';
import { useDataSource } from '@/data/source';
import { initials } from '@/domain/dates';
import { filterTeam, teamRoleDescriptions, teamStatuses } from '@/domain/team';
import { KeyRound } from 'lucide-react';
import { useCanManageTeam, useTeam, useToggleTeamUser, type TeamMember } from './data';
import { TemporaryPasswordDialog } from './TemporaryPasswordDialog';
import { TeamUserDialog } from './TeamUserDialog';

function Restricted() {
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="ADMINISTRAÇÃO DO AMBIENTE" title="Gestão da equipe" description="Esta área está disponível para administradores." />
      <section className="flex flex-col items-center gap-3 rounded-xl border bg-card px-6 py-14 text-center shadow-sm">
        <ShieldCheck className="size-8 text-muted-foreground" aria-hidden />
        <h2 className="text-lg font-semibold">Área administrativa</h2>
        <p className="text-muted-foreground">Solicite ao administrador a atualização dos cadastros da equipe.</p>
      </section>
    </div>
  );
}

export default function TeamPage() {
  const source = useDataSource();
  const { users, current, ready, error } = useTeam();
  const canManage = useCanManageTeam();
  const toggle = useToggleTeamUser();

  const [query, setQuery] = useState('');
  const [role, setRole] = useState('Todos');
  const [status, setStatus] = useState('Todos');
  const [dialog, setDialog] = useState<{ open: boolean; user?: TeamMember }>({ open: false });
  const [passwordFor, setPasswordFor] = useState<TeamMember | undefined>();

  const list = useMemo(() => filterTeam(users, { query, role, status }), [users, query, role, status]);

  if (!canManage) return <Restricted />;
  if (error) return <DataStatus status="invalid" reason={error} />;
  if (!ready) return <p role="status" className="text-muted-foreground">Carregando a equipe…</p>;

  const stats = [
    { label: 'Responsáveis cadastrados', value: users.length, note: 'Equipe do ambiente', icon: Users },
    { label: 'Perfis ativos', value: users.filter((u) => u.status === 'Ativo').length, note: 'Disponíveis para novas atribuições', icon: UserCheck },
    {
      label: 'Administradores ativos',
      value: users.filter((u) => u.role === 'Administrador' && u.status === 'Ativo').length,
      note: 'Gestão da equipe',
      icon: ShieldCheck,
    },
  ];

  const onToggle = (user: TeamMember) =>
    toggle.mutate(user.id, {
      onSuccess: () => toast.success('Status do responsável atualizado.'),
      onError: (error) => toast.error(error.message),
    });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="ADMINISTRAÇÃO DO AMBIENTE"
        title="Equipe e responsáveis"
        description="Cadastre a equipe, defina os perfis e organize as responsabilidades."
        actions={
          <Button onClick={() => setDialog({ open: true })}>
            <Plus aria-hidden /> Cadastrar responsável
          </Button>
        }
      />

      <dl className="grid gap-3 sm:grid-cols-3">
        {stats.map(({ label, value, note, icon: Icon }) => (
          <div key={label} className="rounded-xl border bg-card p-4 shadow-sm">
            <dt className="flex items-center justify-between text-muted-foreground">
              {label}
              <Icon className="size-4" aria-hidden />
            </dt>
            <dd className="font-display text-3xl font-bold">{value}</dd>
            <dd className="text-xs text-muted-foreground">{note}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap items-center gap-3" role="search">
        <div className="relative min-w-0 flex-1 basis-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar nome, e-mail ou setor"
            aria-label="Buscar responsável"
            className="pl-9"
          />
        </div>
        <Select value={role} onValueChange={setRole}>
          <SelectTrigger className="w-full sm:w-44" aria-label="Filtrar perfil">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {['Todos', ...teamRoles].map((v) => (
              <SelectItem key={v} value={v}>
                {v === 'Todos' ? 'Todos os perfis' : v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-full sm:w-40" aria-label="Filtrar status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {['Todos', ...teamStatuses].map((v) => (
              <SelectItem key={v} value={v}>
                {v === 'Todos' ? 'Todos os status' : v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <section className="overflow-hidden rounded-xl border bg-card shadow-sm" aria-label="Responsáveis">
        {list.length ? (
          <>
            <div className="overflow-x-auto">
              <Table className="min-w-[720px]">
                <TableHeader>
                  <TableRow className="bg-muted/50 hover:bg-muted/50">
                    <TableHead className="px-4">Responsável</TableHead>
                    <TableHead className="px-4">Setor / função</TableHead>
                    <TableHead className="px-4">Perfil</TableHead>
                    <TableHead className="px-4">Status</TableHead>
                    <TableHead className="px-4">
                      <span className="sr-only">Ações</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.map((u) => {
                    const self = u.id === current?.id;
                    return (
                      <TableRow key={u.id}>
                        <TableCell className="max-w-72 px-4 py-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <Avatar className="size-9" aria-hidden>
                              <AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">{initials(u.name).toUpperCase()}</AvatarFallback>
                            </Avatar>
                            <span className="min-w-0">
                              <span className="flex items-center gap-2 font-semibold">
                                <span className="truncate">{u.name}</span>
                                {self && <Badge variant="info">Você</Badge>}
                              </span>
                              <span className="block truncate text-xs text-muted-foreground">{u.email || 'E-mail não informado'}</span>
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          {u.department}
                          <span className="block text-xs text-muted-foreground">{u.position || 'Sem função informada'}</span>
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          <Badge variant={u.role === 'Administrador' ? 'info' : 'outline'}>{u.role}</Badge>
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            <Badge variant={u.status === 'Ativo' ? 'success' : 'muted'}>{u.status}</Badge>
                            {source === 'api' && u.hasPassword === false && <Badge variant="outline">Sem acesso</Badge>}
                            {source === 'api' && u.mustChangePassword === true && <Badge variant="warning">Troca de senha pendente</Badge>}
                          </div>
                        </TableCell>
                        <TableCell className="px-4 py-3">
                          <div className="flex justify-end gap-2">
                            <Button variant="outline" size="sm" onClick={() => setDialog({ open: true, user: u })} aria-label={`Editar ${u.name}`}>
                              <Pencil aria-hidden /> Editar
                            </Button>
                            {source === 'api' && !self && (
                              <Button variant="ghost" size="sm" onClick={() => setPasswordFor(u)} aria-label={`Redefinir senha para ${u.name}`}>
                                <KeyRound aria-hidden /> Redefinir senha
                              </Button>
                            )}
                            {!self && (
                              <Button
                                variant={u.status === 'Ativo' ? 'ghost' : 'secondary'}
                                size="sm"
                                onClick={() => onToggle(u)}
                                disabled={toggle.isPending}
                                aria-label={`${u.status === 'Ativo' ? 'Desativar' : 'Ativar'} ${u.name}`}
                              >
                                {u.status === 'Ativo' ? 'Desativar' : 'Ativar'}
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <p className="border-t px-4 py-3 text-sm text-muted-foreground" aria-live="polite">
              {list.length} responsável(is) · A desativação preserva os registros e as atribuições anteriores.
            </p>
          </>
        ) : (
          <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
            <SearchX className="size-8 text-muted-foreground" aria-hidden />
            <h2 className="text-lg font-semibold">Nenhum responsável encontrado</h2>
            <p className="text-muted-foreground">Revise a busca ou os filtros selecionados.</p>
          </div>
        )}
      </section>

      <section className="grid gap-3 sm:grid-cols-3" aria-label="Perfis da equipe">
        {teamRoles.map((r) => (
          <div key={r} className="rounded-xl border bg-card p-4">
            <h2 className="text-base font-semibold">{r}</h2>
            <p className="text-sm text-muted-foreground">{teamRoleDescriptions[r]}</p>
          </div>
        ))}
      </section>

      <Alert>
        <Info aria-hidden />
        <AlertDescription>
          <span>
            <strong>Acessos individuais:</strong> estes cadastros organizam os responsáveis e as atribuições neste ambiente.{' '}
            {source === 'api'
              ? 'Para dar acesso, defina uma senha temporária: a pessoa troca a senha no primeiro login. Desativar encerra as sessões na hora.'
              : 'No modo demonstração não há login individual; com a API, cada responsável recebe uma senha temporária.'}
          </span>
        </AlertDescription>
      </Alert>

      <TemporaryPasswordDialog user={passwordFor} onOpenChange={(open) => !open && setPasswordFor(undefined)} />
      <TeamUserDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
        user={dialog.user}
        isSelf={!!dialog.user && dialog.user.id === current?.id}
      />
    </div>
  );
}
