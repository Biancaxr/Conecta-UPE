import { useState } from 'react';
import { CheckCircle2, FileUp, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useImportPeople, type ImportReport } from './data';

/** Importação CSV em dois passos: validar o arquivo e, depois, gravar as linhas válidas. */
export function ImportPeopleDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const importPeople = useImportPeople();
  const [csv, setCsv] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportReport | null>(null);

  const reset = () => {
    setCsv(null);
    setPreview(null);
    importPeople.reset();
  };

  const onFile = async (file?: File) => {
    reset();
    if (!file) return;
    const text = await file.text();
    setCsv(text);
    importPeople.mutate({ csv: text, dryRun: true }, { onSuccess: setPreview });
  };

  const confirm = () =>
    csv &&
    importPeople.mutate(
      { csv, dryRun: false },
      {
        onSuccess: (report) => {
          toast.success(`${report.created} pessoa(s) importada(s).`);
          onOpenChange(false);
          reset();
        },
      },
    );

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) reset();
        onOpenChange(value);
      }}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Importar pessoas</DialogTitle>
          <DialogDescription>
            Use o mesmo formato do arquivo exportado pela Comunidade (colunas Nome, Vínculo, Etapa, Curso / setor, e-mails…). Nada é gravado antes da sua
            confirmação.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <Label htmlFor="import-file">Arquivo CSV</Label>
          <Input id="import-file" type="file" accept=".csv,text/csv" onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
        {importPeople.isPending && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Verificando o arquivo…
          </p>
        )}
        {importPeople.error && (
          <Alert variant="destructive">
            <AlertDescription>{importPeople.error.message}</AlertDescription>
          </Alert>
        )}
        {preview && (
          <div className="space-y-3">
            <Alert>
              <CheckCircle2 aria-hidden />
              <AlertTitle>
                {preview.valid} de {preview.total} linha(s) prontas para importar
              </AlertTitle>
              {!!preview.rejected.length && <AlertDescription>As linhas abaixo serão ignoradas. Corrija o arquivo e envie de novo, se quiser incluí-las.</AlertDescription>}
            </Alert>
            {!!preview.rejected.length && (
              <ul className="max-h-48 space-y-1 overflow-y-auto rounded-md border p-3 text-sm" aria-label="Linhas com problema">
                {preview.rejected.map((r) => (
                  <li key={r.line}>
                    <span className="font-medium">Linha {r.line}</span>
                    {r.name && ` (${r.name})`}: {r.error}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={confirm} disabled={!preview?.valid || importPeople.isPending}>
            <FileUp aria-hidden /> Importar {preview?.valid ?? ''} pessoa(s)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
