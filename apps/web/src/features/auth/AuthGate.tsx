import { lazy, Suspense, type ReactNode } from 'react';
import { RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AuthLayout } from './AuthLayout';
import { ChangePasswordForm } from './ChangePasswordForm';
import { useSession } from './session';
import '@/features/landing/landing.css';
const LandingPage = lazy(() => import('@/features/landing/LandingPage'));

const LoginScreen = lazy(() => import('./LoginScreen').then((m) => ({ default: m.LoginScreen })));

function Checking() {
  return (
    <div className="grid min-h-dvh place-items-center" role="status">
      <span className="sr-only">Verificando sessão</span>
      <span className="size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-hidden />
    </div>
  );
}

function Unavailable({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  return (
    <AuthLayout>
      <div className="space-y-2">
        <h2 className="text-2xl font-bold">Ambiente indisponível</h2>
        <p className="text-muted-foreground">Não foi possível conectar ao UPE Conecta. Verifique sua conexão e tente novamente.</p>
      </div>
      <Button size="lg" onClick={onRetry} disabled={retrying} className="justify-self-start">
        <RotateCw className={retrying ? 'animate-spin' : undefined} aria-hidden /> Tentar novamente
      </Button>
      <p className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">
        Login e consultas atualizadas precisam de internet. Se o problema persistir, entre em contato com a equipe responsável.
      </p>
    </AuthLayout>
  );
}

/** Mostra login, erro ou o app conforme o estado da sessão (mesma lógica de dist/auth.js). */
export function AuthGate({ children }: { children: ReactNode }) {
  const session = useSession();
  const entry = /^\/(?:novo\/)?$/.test(window.location.pathname) && (
    !window.location.hash || ['#landing-main', '#para-quem', '#como-funciona', '#acompanhar'].includes(window.location.hash)
  );
  if (session.isPending) return <Checking />;
  if (session.isError) return entry
    ? <Suspense fallback={<Checking />}><LandingPage /></Suspense>
    : <Unavailable onRetry={() => session.refetch()} retrying={session.isFetching} />;
  if (session.data.mode === 'anonymous') {
    if (entry) return <Suspense fallback={<Checking />}><LandingPage /></Suspense>;
    return (
      <Suspense fallback={<Checking />}>
        <LoginScreen />
      </Suspense>
    );
  }
  if (session.data.mode === 'authenticated' && session.data.user.mustChangePassword) {
    return (
      <AuthLayout>
        <div className="space-y-2">
          <h2 className="text-2xl font-bold">Crie uma nova senha</h2>
          <p className="text-muted-foreground">
            Você entrou com uma senha temporária. Defina uma senha pessoal para continuar; use a senha temporária como senha atual.
          </p>
        </div>
        <ChangePasswordForm submitLabel="Salvar e continuar" />
      </AuthLayout>
    );
  }
  return <>{children}</>;
}
