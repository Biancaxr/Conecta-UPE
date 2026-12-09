import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useSetTemporaryPassword, type TeamMember } from './data';

/** Gera uma senha temporária legível (sem caracteres ambíguos), com 14 caracteres. */
export function generateTemporaryPassword() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint32Array(14));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

/** Recuperação de acesso sem e-mail: o administrador define a senha e a entrega à pessoa. */
export function TemporaryPasswordDialog({ user, onOpenChange }: { user?: TeamMember; onOpenChange: (open: boolean) => void }) {
  const setPassword = useSetTemporaryPassword();
  const [password, setValue] = useState('');

  useEffect(() => {
    if (user) {
      setValue(generateTemporaryPassword());
      setPassword.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;
    setPassword.mutate(
      { id: user.id, temporaryPassword: password },
      {
        onSuccess: () => {
          toast.success(`Senha temporária definida para ${user.name}.`);
          onOpenChange(false);
        },
      },
    );
  };

  return (
    <Dialog open={!!user} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Senha temporária</DialogTitle>
            <DialogDescription>
              {user?.name} vai usar esta senha no próximo acesso e será obrigado(a) a criar uma nova. As sessões abertas dessa pessoa são encerradas.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="temporary-password">Senha temporária (mínimo de 12 caracteres)</Label>
            <div className="flex gap-2">
              <Input
                id="temporary-password"
                value={password}
                onChange={(e) => setValue(e.target.value)}
                minLength={12}
                maxLength={1024}
                autoComplete="off"
                spellCheck={false}
                className="font-mono"
                required
              />
              <Button type="button" variant="outline" onClick={() => setValue(generateTemporaryPassword())}>
                Gerar outra
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">Copie e entregue à pessoa por um canal seguro. A senha não fica visível depois.</p>
          </div>
          {setPassword.error && (
            <Alert variant="destructive">
              <AlertDescription>{setPassword.error.message}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={setPassword.isPending || password.length < 12}>
              {setPassword.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <KeyRound aria-hidden />} Definir senha
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
