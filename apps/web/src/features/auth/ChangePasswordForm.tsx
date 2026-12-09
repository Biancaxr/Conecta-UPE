import { useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useChangePassword } from '@/features/team/data';

/** Troca da própria senha (obrigatória após senha temporária; opcional em "Meu perfil"). */
export function ChangePasswordForm({ submitLabel = 'Salvar nova senha', onDone }: { submitLabel?: string; onDone?: () => void }) {
  const change = useChangePassword();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [localError, setLocalError] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setLocalError('');
    if (next.length < 12) return setLocalError('A nova senha precisa ter pelo menos 12 caracteres.');
    if (next !== confirm) return setLocalError('A confirmação não é igual à nova senha.');
    change.mutate(
      { currentPassword: current, newPassword: next },
      {
        onSuccess: () => {
          setCurrent('');
          setNext('');
          setConfirm('');
          toast.success('Senha alterada. As outras sessões foram encerradas.');
          onDone?.();
        },
      },
    );
  };

  const error = localError || change.error?.message;
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="password-current">Senha atual</Label>
        <Input id="password-current" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password-new">Nova senha (mínimo de 12 caracteres)</Label>
        <Input id="password-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} minLength={12} required />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password-confirm">Confirme a nova senha</Label>
        <Input id="password-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
      </div>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" disabled={change.isPending} className="justify-self-start">
        {change.isPending && <Loader2 className="animate-spin" aria-hidden />} {submitLabel}
      </Button>
    </form>
  );
}
