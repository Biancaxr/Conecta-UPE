import { Link } from 'react-router';
import { BriefcaseBusiness, Building2, LogOut, Mail, UserPen, Users } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useLogout } from '@/features/auth/session';
import { useCanManageTeam } from '@/features/team/data';
import { useProfileSheet } from './profile-sheet-context';
import { useCurrentProfile } from './useCurrentProfile';

function Detail({ icon: Icon, label, value }: { icon: typeof Mail; label: string; value: string }) {
  return (
    <div className="space-y-0.5">
      <dt className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className="size-4" aria-hidden />
        {label}
      </dt>
      <dd className="pl-6 text-sm">{value || 'Não informado'}</dd>
    </div>
  );
}

/** Painel lateral com os dados de quem está usando o app (substitui a aba de perfil do app atual). */
export function ProfileSheet() {
  const { open, setOpen, opener } = useProfileSheet();
  const profile = useCurrentProfile();
  const logout = useLogout();
  const canManageTeam = useCanManageTeam();
  const close = () => setOpen(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent
        className="w-full gap-0 sm:max-w-md"
        onCloseAutoFocus={(event) => {
          // Sem SheetTrigger, o Radix não sabe para onde devolver o foco.
          if (opener?.isConnected) {
            event.preventDefault();
            opener.focus();
          }
        }}
      >
        <SheetHeader className="border-b p-6">
          <div className="flex items-center gap-4">
            <Avatar className="size-14 rounded-xl">
              <AvatarFallback className="rounded-xl bg-primary text-lg font-semibold text-primary-foreground">
                {profile.initials}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 space-y-1">
              <SheetTitle className="truncate text-lg">{profile.name}</SheetTitle>
              <Badge variant="info">{profile.role}</Badge>
            </div>
          </div>
          <SheetDescription className="pt-2">
            {profile.source === 'api'
              ? 'Conta autenticada na API do piloto.'
              : 'Modo demonstração: o perfil fica salvo neste navegador e não é uma conta real.'}
          </SheetDescription>
        </SheetHeader>
        <dl className="grid gap-4 p-6">
          <Detail icon={Mail} label="E-mail" value={profile.email} />
          <Detail icon={Building2} label="Setor" value={profile.department} />
          <Detail icon={BriefcaseBusiness} label="Função" value={profile.position} />
        </dl>
        <Separator />
        <SheetFooter className="mt-auto gap-2 p-6">
          <Button asChild variant="outline">
            <Link to="/perfil" onClick={close}>
              <UserPen aria-hidden /> Editar meu perfil
            </Link>
          </Button>
          {canManageTeam && (
            <Button asChild variant="outline">
              <Link to="/equipe" onClick={close}>
                <Users aria-hidden /> Equipe e responsáveis
              </Link>
            </Button>
          )}
          {profile.source === 'api' && (
            <Button variant="ghost" onClick={() => logout.mutate()} disabled={logout.isPending}>
              <LogOut aria-hidden /> Sair
            </Button>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
