import { useEffect } from 'react';
import { Link } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { DataStatus } from '@/components/app/DataStatus';
import { PageHeader } from '@/components/app/PageHeader';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { useConectaState } from '@/data/useConectaState';
import { dateLabel, initials } from '@/domain/dates';
import { ChangePasswordForm } from '@/features/auth/ChangePasswordForm';
import { useSession } from '@/features/auth/session';
import { useCanManageTeam, useSaveMyProfile, useTeam } from '@/features/team/data';
import { TextInputField } from '@/features/team/TeamUserDialog';

const schema = z.object({
  name: z.string().trim().min(1, 'Informe o seu nome.').max(100, 'Use até 100 caracteres.'),
  email: z
    .string()
    .trim()
    .max(150, 'Use até 150 caracteres.')
    .refine((v) => !v || z.email().safeParse(v).success, 'Informe um e-mail válido.'),
  // Com a API, o e-mail é o login e é obrigatório (validado também no servidor).
  phone: z.string().trim().max(30, 'Use até 30 caracteres.'),
  department: z.string().trim().min(1, 'Informe o setor.').max(80, 'Use até 80 caracteres.'),
  position: z.string().trim().max(100, 'Use até 100 caracteres.'),
});

type Values = z.infer<typeof schema>;

function Summary({ name, subtitle, role, status, details }: { name: string; subtitle: string; role: string; status?: string; details: Array<[string, string]> }) {
  const canManage = useCanManageTeam();
  return (
    <section className="space-y-4 rounded-xl border bg-card p-6 text-center shadow-sm" aria-label="Resumo do perfil">
      <Avatar className="mx-auto size-20 rounded-2xl">
        <AvatarFallback className="rounded-2xl bg-primary text-2xl font-semibold text-primary-foreground">{initials(name).toUpperCase()}</AvatarFallback>
      </Avatar>
      <div>
        <h2 className="text-xl font-semibold break-words">{name}</h2>
        <p className="text-muted-foreground">{subtitle}</p>
      </div>
      <div className="flex justify-center gap-2">
        <Badge variant="info">{role}</Badge>
        {status && <Badge variant={status === 'Ativo' ? 'success' : 'muted'}>{status}</Badge>}
      </div>
      <dl className="grid gap-3 border-t pt-4 text-left">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-sm">{value || 'Não informado'}</dd>
          </div>
        ))}
      </dl>
      {canManage && (
        <Button asChild variant="outline" className="w-full">
          <Link to="/equipe">
            <Users aria-hidden /> Gerenciar equipe
          </Link>
        </Button>
      )}
    </section>
  );
}

export default function ProfilePage() {
  const data = useConectaState();
  const session = useSession();
  const { current } = useTeam();
  const save = useSaveMyProfile();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: '', email: '', phone: '', department: '', position: '' } });

  useEffect(() => {
    if (current) {
      form.reset({ name: current.name, email: current.email ?? '', phone: current.phone ?? '', department: current.department ?? '', position: current.position ?? '' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  const header = (
    <PageHeader eyebrow="CONTA DO RESPONSÁVEL" title="Meu perfil" description="Atualize seus dados de contato e suas informações profissionais." />
  );

  const api = session.data?.mode === 'authenticated';
  if (!api && data.status !== 'ok') return <DataStatus status={data.status} reason={'reason' in data ? data.reason : undefined} />;
  if (!current) {
    return (
      <div className="space-y-6">
        {header}
        <DataStatus status="invalid" reason="Perfil indisponível. Abra o app atual para recriá-lo." />
      </div>
    );
  }

  const submit = form.handleSubmit((values) =>
    save.mutate(values, {
      onSuccess: () => toast.success('Seu perfil foi atualizado.'),
    }),
  );

  return (
    <div className="space-y-6">
      {header}
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <Summary
          name={current.name}
          subtitle={current.position || 'Equipe institucional'}
          role={current.role}
          status={current.status}
          details={[
            ['Setor', current.department ?? ''],
            [api ? 'E-mail' : 'Cadastro', api ? (current.email ?? '') : current.createdAt ? dateLabel(current.createdAt) : ''],
          ]}
        />
        <section className="rounded-xl border bg-card p-6 shadow-sm" aria-labelledby="profile-form-title">
          <h2 id="profile-form-title" className="mb-4 text-xl font-semibold">
            Dados do perfil
          </h2>
          <Form {...form}>
            <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <TextInputField name="name" label="Nome completo *" maxLength={100} autoComplete="name" />
              </div>
              <TextInputField name="email" label="E-mail" type="email" maxLength={150} autoComplete="email" />
              <TextInputField name="phone" label="Telefone" type="tel" maxLength={30} autoComplete="tel" />
              <TextInputField name="department" label="Setor *" maxLength={80} />
              <TextInputField name="position" label="Cargo ou função" maxLength={100} />
              {save.error && (
                <Alert variant="destructive" className="sm:col-span-2" role="alert">
                  <AlertDescription>{save.error.message}</AlertDescription>
                </Alert>
              )}
              <div className="flex justify-end sm:col-span-2">
                <Button type="submit" disabled={save.isPending}>
                  {save.isPending && <Loader2 className="animate-spin" aria-hidden />} Salvar meu perfil
                </Button>
              </div>
            </form>
          </Form>
          {api && (
            <div className="mt-8 border-t pt-6">
              <h2 className="mb-4 text-xl font-semibold">Trocar senha</h2>
              <ChangePasswordForm />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
