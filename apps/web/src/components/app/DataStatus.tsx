import { ExternalLink } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

/** Aviso quando os dados compartilhados não podem ser lidos (vazios, inválidos ou bloqueados). */
export function DataStatus({ status, reason }: { status: 'empty' | 'invalid' | 'unavailable'; reason?: string }) {
  return (
    <Alert>
      <AlertTitle>{status === 'empty' ? 'Ainda não há dados neste navegador' : 'Não foi possível ler os dados'}</AlertTitle>
      <AlertDescription className="space-y-3">
        <p>{status === 'empty' ? 'Abra o app atual uma vez para que ele crie os dados de exemplo.' : reason}</p>
        <Button asChild variant="outline" size="sm">
          <a href="/">
            Abrir o app atual <ExternalLink aria-hidden />
          </a>
        </Button>
      </AlertDescription>
    </Alert>
  );
}
