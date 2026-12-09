import { isRouteErrorResponse, Link, useRouteError } from 'react-router';
import { RotateCw, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Erro dentro de uma tela: o menu continua disponível. Arquivos de uma versão anterior que
 * não existem mais (depois de uma atualização) também caem aqui; recarregar resolve.
 */
export default function RouteError() {
  const error = useRouteError();
  const detail = isRouteErrorResponse(error) ? `${error.status} ${error.statusText}` : error instanceof Error ? error.message : '';
  if (import.meta.env.DEV) console.error(error);
  return (
    <div role="alert" className="flex flex-col items-center gap-4 py-12 text-center">
      <TriangleAlert className="size-10 text-destructive" aria-hidden />
      <h1 className="text-3xl font-bold">Algo deu errado nesta tela</h1>
      <p className="max-w-lg text-muted-foreground">
        Os dados não foram alterados. Recarregue a página; se o problema continuar, volte ao início e avise a equipe responsável.
      </p>
      {detail && <code className="max-w-full rounded bg-muted px-2 py-1 text-xs break-words text-muted-foreground">{detail}</code>}
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => window.location.reload()}>
          <RotateCw aria-hidden /> Recarregar
        </Button>
        <Button asChild variant="outline">
          <Link to="/">Voltar ao início</Link>
        </Button>
      </div>
    </div>
  );
}
