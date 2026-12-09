import { useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { personStages, personTypes } from '@/data/schema';

const stageVariant = {
  'Pré-ingresso': 'warning',
  'Vínculo ativo': 'success',
  'Pós-graduação': 'info',
  Egresso: 'muted',
} as const;

const swatches = [
  ['primary', 'bg-primary', 'text-primary-foreground'],
  ['sidebar', 'bg-sidebar', 'text-sidebar-foreground'],
  ['destructive', 'bg-destructive', 'text-destructive-foreground'],
  ['success', 'bg-success', 'text-success-foreground'],
  ['warning', 'bg-warning', 'text-warning-foreground'],
  ['secondary', 'bg-secondary', 'text-secondary-foreground'],
  ['muted', 'bg-muted', 'text-muted-foreground'],
  ['background', 'bg-background', 'text-foreground'],
] as const;

const typeScale = [
  ['text-4xl', 'Título de página', 'font-display font-bold'],
  ['text-3xl', 'Título de seção', 'font-display font-bold'],
  ['text-2xl', 'Título de painel', 'font-display font-semibold'],
  ['text-lg', 'Destaque', 'font-semibold'],
  ['text-base', 'Texto de leitura', ''],
  ['text-sm', 'Corpo da interface (padrão)', ''],
  ['text-xs', 'Legenda e metadado (mínimo)', 'text-muted-foreground'],
] as const;


function Section({ id, title, description, children }: { id: string; title: string; description: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-4">
      <div>
        <h2 id={id} className="text-2xl font-semibold">
          {title}
        </h2>
        <p className="text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}

function FormExample() {
  const [submitted, setSubmitted] = useState(false);
  const [name, setName] = useState('');
  const nameError = submitted && !name.trim() ? 'Informe o nome completo.' : '';

  return (
    <Card>
      <CardContent>
        <form
          noValidate
          className="grid gap-4 md:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            setSubmitted(true);
            if (name.trim()) toast.success('Exemplo validado. Nada foi gravado.');
          }}
        >
          <div className="grid gap-2 md:col-span-2">
            <Label htmlFor="ref-name">Nome completo</Label>
            <Input
              id="ref-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={!!nameError}
              aria-describedby={nameError ? 'ref-name-error' : undefined}
            />
            {nameError && (
              <p id="ref-name-error" className="text-sm text-destructive">
                {nameError}
              </p>
            )}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ref-type">Tipo de vínculo</Label>
            <Select defaultValue={personTypes[0]}>
              <SelectTrigger id="ref-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {personTypes.map((type) => (
                  <SelectItem key={type} value={type}>
                    {type}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ref-email">E-mail pessoal</Label>
            <Input id="ref-email" type="email" placeholder="nome@exemplo.com" />
          </div>
          <div className="grid gap-2 md:col-span-2">
            <Label htmlFor="ref-notes">Observações</Label>
            <Textarea id="ref-notes" rows={3} />
          </div>
          <div className="flex items-center gap-2 md:col-span-2">
            <Checkbox id="ref-consent" defaultChecked />
            <Label htmlFor="ref-consent" className="font-normal">
              Aceita receber comunicações institucionais
            </Label>
          </div>
          <div className="flex justify-end gap-2 md:col-span-2">
            <Button type="reset" variant="outline" onClick={() => { setName(''); setSubmitted(false); }}>
              Limpar
            </Button>
            <Button type="submit">Validar</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export default function ReferencePage() {
  const reduce = useReducedMotion();
  const tap = reduce ? undefined : { scale: 0.97 };

  return (
    <div>


      <div className="space-y-12">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold md:text-4xl">Referência de componentes</h1>
          <p className="max-w-2xl text-base text-muted-foreground">
            Esta página existe para revisar a fundação antes da migração das telas. Ela não altera nenhum dado.
          </p>
        </div>



        <Section id="cores" title="Cores" description="Tokens definidos em src/styles/globals.css. Componentes usam só estes nomes.">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {swatches.map(([name, bg, fg]) => (
              <div key={name} className={`flex h-20 items-end rounded-lg border p-3 shadow-sm ${bg} ${fg}`}>
                <span className="text-sm font-medium">{name}</span>
              </div>
            ))}
          </div>
        </Section>

        <Section id="tipografia" title="Tipografia" description="DM Sans para texto e Manrope para títulos. Nada abaixo de 12px.">
          <Card>
            <CardContent className="divide-y">
              {typeScale.map(([size, label, extra]) => (
                <div key={size} className="flex flex-wrap items-baseline gap-x-6 gap-y-1 py-3">
                  <code className="w-24 text-xs text-muted-foreground">{size}</code>
                  <span className={`${size} ${extra}`}>{label}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </Section>

        <Section id="acoes" title="Botões e etiquetas" description="Variantes do shadcn/ui com o tema do Conecta e retorno de clique com Motion.">
          <Card>
            <CardContent className="space-y-6">
              <div className="flex flex-wrap gap-3">
                {(['default', 'secondary', 'outline', 'ghost', 'destructive', 'link'] as const).map((variant) => (
                  <motion.div key={variant} whileTap={tap}>
                    <Button variant={variant}>{variant === 'default' ? 'Cadastrar pessoa' : variant}</Button>
                  </motion.div>
                ))}
                <motion.div whileTap={tap}>
                  <Button disabled>Desabilitado</Button>
                </motion.div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button size="sm">Pequeno</Button>
                <Button>Padrão</Button>
                <Button size="lg">
                  <Plus /> Grande
                </Button>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button size="icon" variant="outline" aria-label="Nova pessoa">
                      <Plus />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Nova pessoa</TooltipContent>
                </Tooltip>
              </div>
              <Separator />
              <div className="flex flex-wrap gap-2">
                {personStages.map((stage) => (
                  <Badge key={stage} variant={stageVariant[stage]}>
                    {stage}
                  </Badge>
                ))}
                <Badge variant="destructive">Prazo vencido</Badge>
                <Badge variant="outline">Discente</Badge>
              </div>
            </CardContent>
          </Card>
        </Section>

        <Section id="formulario" title="Formulário" description="Rótulos visíveis, erro ligado ao campo por aria-describedby e foco visível.">
          <FormExample />
        </Section>

        <Section id="sobreposicoes" title="Janelas, painéis e avisos" description="Dialog substitui o modal atual; Sheet será o painel de perfil; Sonner substitui o toast.">
          <Card>
            <CardContent className="flex flex-wrap gap-3">
              <Dialog>
                <DialogTrigger asChild>
                  <Button>Abrir janela</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Cadastrar pessoa</DialogTitle>
                    <DialogDescription>Exemplo de janela. Esc ou o botão Fechar encerram sem gravar.</DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-2">
                    <Label htmlFor="dialog-name">Nome completo</Label>
                    <Input id="dialog-name" />
                  </div>
                  <DialogFooter>
                    <DialogClose asChild>
                      <Button variant="outline">Fechar</Button>
                    </DialogClose>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
              <Sheet>
                <SheetTrigger asChild>
                  <Button variant="outline">Abrir painel lateral</Button>
                </SheetTrigger>
                <SheetContent>
                  <SheetHeader>
                    <SheetTitle>Meu perfil</SheetTitle>
                    <SheetDescription>Exemplo do painel lateral que substituirá a aba de perfil.</SheetDescription>
                  </SheetHeader>
                </SheetContent>
              </Sheet>
              <Button variant="secondary" onClick={() => toast.success('Informações salvas. Histórico atualizado.')}>
                Aviso de sucesso
              </Button>
              <Button variant="secondary" onClick={() => toast.error('Este e-mail já pertence a outra pessoa.')}>
                Aviso de erro
              </Button>
            </CardContent>
          </Card>
        </Section>

        <Section id="carregamento" title="Carregamento" description="Toda tela nova terá estado de carregamento, vazio e erro.">
          <Card>
            <CardContent className="space-y-3" aria-hidden>
              <Skeleton className="h-6 w-1/3" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
            </CardContent>
          </Card>
        </Section>
      </div>
    </div>
  );
}
