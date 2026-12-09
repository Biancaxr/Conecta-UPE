import { Link } from 'react-router';
import { Archive, ClipboardPlus, Pencil, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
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
import { useDataSource } from '@/data/source';
import { useArchivePerson } from './data';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import type { Person } from '@/data/schema';
import { dateLabel, initials } from '@/domain/dates';
import { StageBadge, TypeBadge } from './badges';
import { PersonWorkspace } from '@/features/institution/PersonWorkspace';
import { useCanEdit } from '@/features/operations/data';

function SectionTitle({ children }: { children: string }) {
  return <h3 className="text-xs font-semibold tracking-[0.14em] text-muted-foreground">{children}</h3>;
}

/** Perfil de relacionamento: contatos, vínculo, preferência e histórico (antes um modal no app atual). */
export function PersonDetailSheet({
  person,
  onOpenChange,
  onEdit,
  opener,
}: {
  person?: Person;
  onOpenChange: (open: boolean) => void;
  onEdit: (person: Person) => void;
  opener?: HTMLElement | null;
}) {
  const source = useDataSource();
  const canEdit = useCanEdit();
  const archive = useArchivePerson();
  const details: Array<[string, string | undefined]> = person
    ? [
        ['E-mail institucional', person.email],
        ['E-mail pessoal', person.personal],
        ['Telefone / WhatsApp', person.phone],
        ['Curso ou setor', person.course],
        ['Período', person.period ? `${person.period}º período` : 'Não se aplica'],
        ['Situação profissional', person.employment],
        ['Nascimento', person.birthday ? dateLabel(person.birthday) : ''],
        ['Ingresso', person.joined ? dateLabel(person.joined) : ''],
      ]
    : [];

  return (
    <Sheet open={!!person} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 sm:max-w-xl" onCloseAutoFocus={event=>{if(opener?.isConnected){event.preventDefault();opener.focus({preventScroll:true});}}}>
        {person && (
          <>
            <SheetHeader className="border-b p-6">
              <div className="flex items-center gap-4">
                <Avatar className="size-14 rounded-xl">
                  <AvatarFallback className="rounded-xl bg-primary text-lg font-semibold text-primary-foreground">
                    {initials(person.name).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 space-y-1.5">
                  <SheetTitle className="text-lg break-words">{person.name}</SheetTitle>
                  <div className="flex flex-wrap gap-1.5">
                    <TypeBadge type={person.type} />
                    <StageBadge stage={person.stage} />
                  </div>
                </div>
              </div>
              <SheetDescription className="pt-2">Contatos, vínculo e histórico cadastral.</SheetDescription>
            </SheetHeader>

            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              <dl className="grid gap-4 sm:grid-cols-2">
                {details.map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="text-sm break-words">{value || 'Não informado'}</dd>
                  </div>
                ))}
              </dl>

              {!person.personal && (
                <Alert>
                  <TriangleAlert aria-hidden />
                  <AlertDescription>
                    <span>
                      <strong>Contato a completar:</strong> esta pessoa ainda não tem e-mail pessoal cadastrado.
                    </span>
                  </AlertDescription>
                </Alert>
              )}

              <section className="space-y-2">
                <SectionTitle>PREFERÊNCIA DE COMUNICAÇÃO</SectionTitle>
                <Badge variant={person.consent ? 'success' : 'muted'}>
                  {person.consent ? 'Recebimento de comunicações ativo' : 'Não receber comunicações'}
                </Badge>
              </section>

              <section className="space-y-2">
                <SectionTitle>CONTEXTO DO RELACIONAMENTO</SectionTitle>
                <p className="text-sm whitespace-pre-wrap text-muted-foreground">{person.notes || 'Nenhuma observação registrada.'}</p>
              </section>

              <section className="space-y-3">
                <SectionTitle>HISTÓRICO DO VÍNCULO</SectionTitle>
                <ol className="space-y-3 border-l pl-4">
                  {[...(person.history ?? [])].reverse().map((entry, index) => (
                    <li key={`${entry.at}-${index}`} className="relative">
                      <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-background bg-primary" aria-hidden />
                      <p className="text-sm font-medium">{entry.text}</p>
                      <p className="text-xs text-muted-foreground">
                        {dateLabel(entry.at)}
                        {typeof entry.author === 'string' && entry.author && ` · ${entry.author}`}
                      </p>
                    </li>
                  ))}
                </ol>
              </section>
              <PersonWorkspace personId={person.id}/>
            </div>

            <SheetFooter className="border-t p-4 sm:px-6">
              {source === 'api' && canEdit && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="ghost">
                      <Archive aria-hidden /> Arquivar
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Arquivar {person.name}?</AlertDialogTitle>
                      <AlertDialogDescription>
                        O cadastro sai das listas e das campanhas, e os e-mails ficam livres para um novo cadastro. O histórico é mantido.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() =>
                          archive.mutate(person.id, {
                            onSuccess: () => {
                              toast.success('Cadastro arquivado.');
                              onOpenChange(false);
                            },
                            onError: (error) => toast.error(error.message),
                          })
                        }
                      >
                        Arquivar
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
              {canEdit && <Button asChild variant="outline">
                <Link to={`/processos?criar=1&vinculo=${encodeURIComponent(person.id)}`}>
                  <ClipboardPlus aria-hidden /> Criar processo
                </Link>
              </Button>}
              {canEdit && <Button onClick={() => onEdit(person)}>
                <Pencil aria-hidden /> Editar cadastro
              </Button>}
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
