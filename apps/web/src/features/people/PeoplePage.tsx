import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef, type SortingState } from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Download, Pencil, Plus, Search, SearchX, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { DataStatus } from '@/components/app/DataStatus';
import { PageHeader } from '@/components/app/PageHeader';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { personStages, personTypes, type Person } from '@/data/schema';
import { useDataSource } from '@/data/source';
import { initials } from '@/domain/dates';
import { peopleCsvRows, toCsv } from '@/domain/export';
import { downloadText } from '@/lib/download';
import { ContactBadge, StageBadge, TypeBadge } from './badges';
import { useFetchAllPeople, usePeopleList, usePerson, type PeopleQuery } from './data';
import { ImportPeopleDialog } from './ImportPeopleDialog';
import { PersonDetailSheet } from './PersonDetailSheet';
import { PersonFormDialog } from './PersonFormDialog';
import { useCanEdit } from '@/features/operations/data';

const PAGE_SIZE = 10;

function SortButton({ label, sorted, onClick }: { label: string; sorted: false | 'asc' | 'desc'; onClick: () => void }) {
  const Icon = sorted === 'asc' ? ArrowUp : sorted === 'desc' ? ArrowDown : ArrowUpDown;
  return (
    <Button variant="ghost" size="sm" className="-ml-3 h-8 text-xs font-semibold tracking-wide" onClick={onClick}>
      {label}
      <Icon className={sorted ? 'opacity-100' : 'opacity-40'} aria-hidden />
    </Button>
  );
}

export default function PeoplePage() {
  const source = useDataSource();
  const canEdit = useCanEdit();
  const opener = useRef<HTMLElement|null>(null);
  const [params, setParams] = useSearchParams();
  // Durante a transição para outra tela este componente ainda existe; só reage ao próprio endereço.
  const { pathname } = useLocation();
  const active = pathname === '/comunidade';
  const query = params.get('q') ?? '';
  const type = params.get('tipo') ?? 'Todos';
  const stage = params.get('etapa') ?? 'Todas';
  const selectedId = params.get('pessoa');
  const filtering = !!query || type !== 'Todos' || stage !== 'Todas';

  const [sorting, setSorting] = useState<SortingState>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<Person | undefined>();

  const listQuery: PeopleQuery = {
    q: query,
    type,
    stage,
    sort: sorting[0]?.id as PeopleQuery['sort'],
    dir: sorting[0]?.desc ? 'desc' : 'asc',
    page: pageIndex + 1,
    pageSize: PAGE_SIZE,
  };
  const list = usePeopleList(listQuery);
  const { person: selected } = usePerson(selectedId);
  const fetchAll = useFetchAllPeople();
  const ready = list.status === 'ok';
  const total = list.status === 'ok' ? list.data.total : 0;
  const rows = useMemo(() => (list.status === 'ok' ? list.data.items : []), [list]);

  /** Filtros ficam no endereço: dá para compartilhar e o botão Voltar funciona. */
  const setParam = (key: string, value: string, empty: string) => {
    const next = new URLSearchParams(params);
    if (value && value !== empty) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: key !== 'pessoa' });
    if (key !== 'pessoa') setPageIndex(0);
  };

  const openPerson = (person: Person) => {opener.current=document.activeElement as HTMLElement;setParam('pessoa', person.id, '');};
  const openForm = (person?: Person) => {
    setEditing(person);
    setFormOpen(true);
  };

  // /comunidade?novo=1 (central de comandos) abre o cadastro direto.
  useEffect(() => {
    if (!active || params.get('novo') !== '1' || !ready) return;
    openForm();
    setParam('novo', '', '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, ready]);

  const columns = useMemo<ColumnDef<Person>[]>(
    () => [
      {
        id: 'name',
        // O acessor só habilita o botão de ordenar; quem ordena é a origem dos dados.
        accessorFn: (p) => p.name,
        header: 'Pessoa',
        cell: ({ row: { original: p } }) => (
          <button
            type="button"
            onClick={() => openPerson(p)}
            className="flex min-w-0 items-center gap-3 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Avatar className="size-9" aria-hidden>
              <AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">{initials(p.name).toUpperCase()}</AvatarFallback>
            </Avatar>
            <span className="min-w-0">
              <span className="block truncate font-semibold text-foreground hover:underline">{p.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{p.email || p.personal || 'Sem e-mail'}</span>
            </span>
          </button>
        ),
      },
      { id: 'type', accessorFn: (p) => p.type, header: 'Vínculo', cell: ({ row }) => <TypeBadge type={row.original.type} /> },
      {
        id: 'course',
        accessorFn: (p) => p.course,
        header: 'Curso / setor',
        cell: ({ row: { original: p } }) => (
          <span>
            {p.course}
            {p.period && <span className="block text-xs text-muted-foreground">{p.period}º período</span>}
          </span>
        ),
      },
      { id: 'stage', accessorFn: (p) => p.stage, header: 'Jornada', cell: ({ row }) => <StageBadge stage={row.original.stage} /> },
      { id: 'contact', accessorFn: (p) => !!p.personal, header: 'Contato pessoal', cell: ({ row }) => <ContactBadge personal={row.original.personal} /> },
      {
        id: 'actions',
        header: () => <span className="sr-only">Ações</span>,
        enableSorting: false,
        cell: ({ row: { original: p } }) => canEdit ? (
          <Button variant="ghost" size="icon-sm" aria-label={`Editar ${p.name}`} onClick={() => openForm(p)}>
            <Pencil aria-hidden />
          </Button>
        ) : null,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [params, canEdit],
  );

  // Ordenação e paginação acontecem na origem dos dados (API ou lista local), não na tabela.
  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    manualSorting: true,
    manualPagination: true,
    rowCount: total,
    onSortingChange: (updater) => {
      setSorting(updater);
      setPageIndex(0);
    },
    getCoreRowModel: getCoreRowModel(),
  });

  const exportCsv = async () => {
    try {
      const people = await fetchAll(listQuery);
      downloadText('comunidade-upe.csv', toCsv(peopleCsvRows(people)), 'text/csv;charset=utf-8');
      toast.success('Arquivo de contatos exportado.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const clearFilters = () => {
    setParams(new URLSearchParams(), { replace: true });
    setPageIndex(0);
  };

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="RELACIONAMENTO ACADÊMICO"
        title="Gestão da comunidade"
        description="Consulte cadastros, atualize contatos e gerencie os vínculos institucionais."
        actions={
          <>
            {source === 'api' && canEdit && (
              <Button variant="outline" onClick={() => setImportOpen(true)} disabled={!ready}>
                <Upload aria-hidden /> Importar CSV
              </Button>
            )}
            {canEdit && <Button onClick={() => openForm()} disabled={!ready}>
              <Plus aria-hidden /> Cadastrar pessoa
            </Button>}
          </>
        }
      />

      {list.status === 'empty' || list.status === 'invalid' || list.status === 'unavailable' ? (
        <DataStatus status={list.status} reason={list.reason} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3" role="search">
            <div className="relative min-w-0 flex-1 basis-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                type="search"
                value={query}
                onChange={(e) => setParam('q', e.target.value, '')}
                placeholder="Buscar por nome, e-mail ou curso"
                aria-label="Buscar pessoas"
                className="pl-9"
              />
            </div>
            <Select value={type} onValueChange={(v) => setParam('tipo', v, 'Todos')}>
              <SelectTrigger className="w-full sm:w-44" aria-label="Filtrar tipo de vínculo">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {['Todos', ...personTypes].map((v) => (
                  <SelectItem key={v} value={v}>
                    {v === 'Todos' ? 'Todos os vínculos' : v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={stage} onValueChange={(v) => setParam('etapa', v, 'Todas')}>
              <SelectTrigger className="w-full sm:w-48" aria-label="Filtrar etapa da jornada">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {['Todas', ...personStages].map((v) => (
                  <SelectItem key={v} value={v}>
                    {v === 'Todas' ? 'Todas as etapas' : v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={exportCsv} disabled={!total}>
              <Download aria-hidden /> Exportar CSV
            </Button>
          </div>

          <section
            className="overflow-hidden rounded-xl border bg-card shadow-sm"
            aria-label="Pessoas"
            aria-busy={list.status === 'loading' || (list.status === 'ok' && list.fetching)}
          >
            {list.status === 'loading' ? (
              <div className="space-y-3 p-4" role="status" aria-label="Carregando pessoas">
                {Array.from({ length: 5 }, (_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : list.status === 'error' ? (
              <Alert variant="destructive" className="m-4 w-auto">
                <AlertDescription>{list.message}</AlertDescription>
              </Alert>
            ) : total ? (
              <>
                <div className="overflow-x-auto">
                  <Table className="people-data-table min-w-[760px]">
                    <TableHeader>
                      {table.getHeaderGroups().map((group) => (
                        <TableRow key={group.id} className="bg-muted/50 hover:bg-muted/50">
                          {group.headers.map((header) => {
                            const sorted = header.column.getIsSorted();
                            const sortable = header.column.getCanSort();
                            return (
                              <TableHead
                                key={header.id}
                                aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : sortable ? 'none' : undefined}
                                className="px-4"
                              >
                                {sortable ? (
                                  <SortButton
                                    label={String(header.column.columnDef.header)}
                                    sorted={sorted}
                                    onClick={header.column.getToggleSortingHandler() as () => void}
                                  />
                                ) : (
                                  flexRender(header.column.columnDef.header, header.getContext())
                                )}
                              </TableHead>
                            );
                          })}
                        </TableRow>
                      ))}
                    </TableHeader>
                    <TableBody>
                      {table.getRowModel().rows.map((row) => (
                        <TableRow key={row.id}>
                          {row.getVisibleCells().map((cell) => (
                            <TableCell key={cell.id} className="max-w-72 px-4 py-3">
                              {flexRender(cell.column.columnDef.cell, cell.getContext())}
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm text-muted-foreground">
                  <p aria-live="polite">{total} pessoa(s) encontrada(s) · Clique em um nome para abrir o perfil completo.</p>
                  {pageCount > 1 && (
                    <nav className="flex items-center gap-2" aria-label="Paginação">
                      <Button variant="outline" size="icon-sm" onClick={() => setPageIndex((i) => i - 1)} disabled={pageIndex === 0} aria-label="Página anterior">
                        <ChevronLeft aria-hidden />
                      </Button>
                      <span>
                        Página {pageIndex + 1} de {pageCount}
                      </span>
                      <Button
                        variant="outline"
                        size="icon-sm"
                        onClick={() => setPageIndex((i) => i + 1)}
                        disabled={pageIndex + 1 >= pageCount}
                        aria-label="Próxima página"
                      >
                        <ChevronRight aria-hidden />
                      </Button>
                    </nav>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
                <SearchX className="size-8 text-muted-foreground" aria-hidden />
                <h2 className="text-lg font-semibold">{filtering ? 'Nenhuma pessoa encontrada' : 'Nenhuma pessoa cadastrada'}</h2>
                <p className="text-muted-foreground">
                  {filtering ? 'Experimente outro nome ou ajuste os filtros.' : 'Cadastre a primeira pessoa ou importe uma planilha CSV.'}
                </p>
                {filtering && (
                  <Button variant="outline" onClick={clearFilters}>
                    Limpar filtros
                  </Button>
                )}
              </div>
            )}
          </section>
          <p className="text-xs text-muted-foreground">
            {source === 'api'
              ? 'Cadastros armazenados no banco do piloto. Todas as alterações ficam registradas no histórico.'
              : 'Dados fictícios de demonstração. Os contatos são armazenados apenas neste navegador.'}
          </p>
        </>
      )}

      <PersonDetailSheet person={selected} opener={opener.current} onOpenChange={(open) => !open && setParam('pessoa', '', '')} onEdit={(p) => openForm(p)} />
      <PersonFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        person={editing}
        onSaved={(saved) => {
          if (!editing) openPerson(saved);
        }}
      />
      {source === 'api' && <ImportPeopleDialog open={importOpen} onOpenChange={setImportOpen} />}
    </div>
  );
}
