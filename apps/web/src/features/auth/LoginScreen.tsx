import { useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AuthLayout } from './AuthLayout';
import { useLogin } from './session';

export function LoginScreen() {
  const login = useLogin();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    login.mutate({ email: email.trim(), password });
  }

  const message = login.error?.message;

  return (
    <AuthLayout>
      <div className="space-y-2">
        <h2 className="text-2xl font-bold">Acesse o Conecta</h2>
        <p className="text-muted-foreground">Use as credenciais fornecidas pela administração do ambiente.</p>
      </div>
      <form onSubmit={submit} className="grid gap-4" aria-describedby={message ? 'login-message' : undefined}>
        <div className="grid gap-2">
          <Label htmlFor="login-email">E-mail institucional</Label>
          <Input
            id="login-email"
            name="email"
            type="email"
            autoComplete="username"
            maxLength={254}
            required
            autoFocus
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={!!message}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="login-password">Senha</Label>
          <Input
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            maxLength={1024}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={!!message}
          />
        </div>
        <p id="login-message" role="alert" className="min-h-5 text-sm text-destructive">
          {message}
        </p>
        <Button type="submit" size="lg" disabled={login.isPending}>
          {login.isPending && <Loader2 className="animate-spin" aria-hidden />}
          {login.isPending ? 'Entrando…' : 'Entrar no ambiente'}
        </Button>
      </form>
      <a className="crm-home-link" href={import.meta.env.BASE_URL + "inicio"}>Voltar para a página inicial do CRM</a>
      <p className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">
        Problemas de acesso? Solicite ao administrador a ativação ou atualização do seu perfil.
      </p>
    </AuthLayout>
  );
}
