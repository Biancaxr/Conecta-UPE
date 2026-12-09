import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Info, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { teamRoles, type TeamUser } from '@/data/schema';
import { teamStatuses } from '@/domain/team';
import { useDataSource } from '@/data/source';
import { useSaveTeamUser } from './data';
import { generateTemporaryPassword } from './TemporaryPasswordDialog';

const email = z.string().trim().max(150, 'Use até 150 caracteres.');

export const teamUserSchema = z.object({
  name: z.string().trim().min(1, 'Informe o nome do responsável.').max(100, 'Use até 100 caracteres.'),
  email: email.min(1, 'Informe o e-mail do responsável.').pipe(z.email('Informe um e-mail válido.')),
  phone: z.string().trim().max(30, 'Use até 30 caracteres.'),
  department: z.string().trim().min(1, 'Informe o setor.').max(80, 'Use até 80 caracteres.'),
  position: z.string().trim().max(100, 'Use até 100 caracteres.'),
  role: z.enum(teamRoles),
  status: z.enum(teamStatuses),
  temporaryPassword: z.string().refine((v) => !v || v.length >= 12, 'A senha precisa ter pelo menos 12 caracteres.').optional(),
});

type Values = z.infer<typeof teamUserSchema>;

const blank: Values = { name: '', email: '', phone: '', department: '', position: '', role: 'Responsável', status: 'Ativo', temporaryPassword: '' };

export function TextInputField({ name, label, ...props }: { name: string; label: string } & React.ComponentProps<'input'>) {
  return (
    <FormField
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input {...props} {...field} value={field.value ?? ''} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export function TeamUserDialog({
  open,
  onOpenChange,
  user,
  isSelf,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user?: TeamUser;
  isSelf: boolean;
}) {
  const save = useSaveTeamUser();
  const source = useDataSource();
  const form = useForm<Values>({ resolver: zodResolver(teamUserSchema), defaultValues: blank });

  useEffect(() => {
    if (!open) return;
    form.reset(
      user
        ? {
            name: user.name,
            email: user.email ?? '',
            phone: user.phone ?? '',
            department: user.department ?? '',
            position: user.position ?? '',
            role: (teamRoles as readonly string[]).includes(user.role) ? (user.role as Values['role']) : 'Responsável',
            status: user.status === 'Inativo' ? 'Inativo' : 'Ativo',
          }
        : blank,
    );
    save.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user?.id]);

  const submit = form.handleSubmit((values) =>
    save.mutate(
      { input: values, id: user?.id },
      {
        onSuccess: () => {
          toast.success('Responsável salvo na equipe.');
          onOpenChange(false);
        },
      },
    ),
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(92dvh,760px)] flex-col gap-0 p-0 sm:max-w-xl">
        <DialogHeader className="border-b p-6">
          <DialogTitle>{user ? 'Editar responsável' : 'Cadastrar responsável'}</DialogTitle>
          <DialogDescription>Preencha os dados profissionais e o perfil da pessoa na equipe.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
            <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-6 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <TextInputField name="name" label="Nome completo *" maxLength={100} autoComplete="off" />
              </div>
              <TextInputField name="email" label="E-mail *" type="email" maxLength={150} />
              <TextInputField name="phone" label="Telefone" type="tel" maxLength={30} />
              <TextInputField name="department" label="Setor *" maxLength={80} />
              <TextInputField name="position" label="Cargo ou função" maxLength={100} />
              {isSelf ? (
                <>
                  <div className="grid gap-2">
                    <Label htmlFor="self-role">Perfil</Label>
                    <Input id="self-role" value="Administrador" readOnly />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="self-status">Status</Label>
                    <Input id="self-status" value="Ativo" readOnly />
                  </div>
                </>
              ) : (
                (['role', 'status'] as const).map((name) => (
                  <FormField
                    key={name}
                    name={name}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{name === 'role' ? 'Perfil na equipe' : 'Status do cadastro'}</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {(name === 'role' ? teamRoles : teamStatuses).map((option) => (
                              <SelectItem key={option} value={option}>
                                {option}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )}
                  />
                ))
              )}
              {source === 'api' && !user && (
                <div className="grid gap-2 sm:col-span-2">
                  <TextInputField name="temporaryPassword" label="Senha temporária (opcional)" autoComplete="off" spellCheck={false} className="font-mono" />
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Button type="button" variant="outline" size="sm" onClick={() => form.setValue('temporaryPassword', generateTemporaryPassword())}>
                      Gerar senha
                    </Button>
                    Sem senha, a pessoa fica disponível para atribuições, mas não entra no sistema.
                  </div>
                </div>
              )}
              <Alert className="sm:col-span-2">
                <Info aria-hidden />
                <AlertDescription>
                  {isSelf
                    ? 'O administrador não pode desativar o próprio perfil nem remover sua própria função administrativa.'
                    : 'O cadastro disponibiliza o responsável para atribuições em processos e eventos. Não é enviado convite nem criada uma senha.'}
                </AlertDescription>
              </Alert>
              {save.error && (
                <Alert variant="destructive" className="sm:col-span-2" role="alert">
                  <AlertDescription>{save.error.message}</AlertDescription>
                </Alert>
              )}
            </div>
            <DialogFooter className="border-t p-4 sm:px-6">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && <Loader2 className="animate-spin" aria-hidden />} Salvar responsável
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
