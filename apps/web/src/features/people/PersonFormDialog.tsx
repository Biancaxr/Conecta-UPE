import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Info, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { personStages, personTypes, type Person } from '@/data/schema';
import { courses, emptyPersonInput, employmentOptions, personToInput, type PersonInput } from '@/domain/community';
import { today } from '@/domain/dates';
import { useSavePerson } from './data';
import { useDataSource } from '@/data/source';
import { useInstitution } from '@/features/institution/context';

const optionalEmail = z.string().trim().max(150, 'Use até 150 caracteres.').refine((v) => !v || z.email().safeParse(v).success, 'Informe um e-mail válido.');
const pastDate = z.string().refine((v) => !v || v <= today(), 'A data não pode ser futura.');

/**
 * Validação do formulário. As regras de negócio (e-mail repetido etc.) continuam no domínio
 * (src/domain/community.ts); aqui ficam os formatos que o app atual validava pelo navegador,
 * mais as duas regras que dá para mostrar no próprio campo.
 */
const schema = z
  .object({
    name: z.string().trim().min(1, 'Informe o nome da pessoa.').max(100, 'Use até 100 caracteres.'),
    type: z.enum(personTypes),
    stage: z.enum(personStages),
    // Cadastros importados podem ter outros cursos; a lista é só a sugestão do formulário.
    course: z.string().trim().min(1, 'Informe o curso ou setor.').max(100, 'Use até 100 caracteres.'),
    period: z.string().refine((v) => !v || (/^\d+$/.test(v) && +v >= 1 && +v <= 20), 'Informe um período de 1 a 20.'),
    email: optionalEmail,
    personal: optionalEmail,
    phone: z.string().trim().max(30, 'Use até 30 caracteres.'),
    birthday: pastDate,
    joined: pastDate,
    employment: z.enum(employmentOptions),
    notes: z.string().max(1500, 'Use até 1.500 caracteres.'),
    consent: z.boolean(),
  })
  .superRefine((d, ctx) => {
    if (!d.email && !d.personal) ctx.addIssue({ code: 'custom', path: ['email'], message: 'Preencha pelo menos um e-mail de contato.' });
    if (d.stage === 'Egresso' && !d.personal) {
      ctx.addIssue({ code: 'custom', path: ['personal'], message: 'Para um egresso, informe o e-mail pessoal para manter o vínculo.' });
    }
  });

type Values = z.infer<typeof schema>;

function SelectField({ name, label, options }: { name: 'type' | 'stage' | 'course' | 'employment'; label: string; options: readonly string[] }) {
  return (
    <FormField
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <Select value={field.value} onValueChange={field.onChange}>
            <FormControl>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function TextField({ name, label, type = 'text', ...props }: { name: keyof Values; label: string; type?: string } & React.ComponentProps<'input'>) {
  return (
    <FormField
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input type={type} {...props} {...field} value={field.value ?? ''} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export function PersonFormDialog({
  open,
  onOpenChange,
  person,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  person?: Person;
  onSaved?: (person: Person) => void;
}) {
  const save = useSavePerson();
  const source = useDataSource();
  const institution = useInstitution();
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: emptyPersonInput() as Values });

  // Recomeça o formulário sempre que abrir (nova pessoa ou outra pessoa).
  useEffect(() => {
    if (!open) return;
    const input = person ? personToInput(person) : emptyPersonInput();
    const known = <T extends string>(list: readonly T[], value: string, fallback: T) => ((list as readonly string[]).includes(value) ? (value as T) : fallback);
    form.reset({
      ...input,
      type: known(personTypes, input.type, 'Discente'),
      stage: known(personStages, input.stage, 'Pré-ingresso'),
      course: source === 'api' && !person ? '' : input.course || 'Sistemas de Informação',
      employment: known(employmentOptions, input.employment, 'Não informado'),
    });
    save.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, person?.id]);

  const submit = form.handleSubmit((values) => {
    save.mutate(
      { input: values as PersonInput, id: person?.id },
      {
        onSuccess: (saved) => {
          toast.success('Informações salvas. Histórico atualizado.');
          onOpenChange(false);
          onSaved?.(saved);
        },
      },
    );
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(92dvh,860px)] flex-col gap-0 p-0 sm:max-w-2xl">
        <DialogHeader className="border-b p-6">
          <DialogTitle>{person ? 'Editar cadastro' : 'Cadastrar pessoa'}</DialogTitle>
          <DialogDescription>Preencha os dados pessoais, os contatos e o vínculo institucional.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
            <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-6 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <TextField name="name" label="Nome completo *" maxLength={100} autoComplete="off" />
              </div>
              <SelectField name="type" label="Tipo de vínculo" options={personTypes} />
              <SelectField name="stage" label="Etapa da jornada" options={personStages} />
              {source === 'api' ? <>
                <TextField name="course" label="Curso ou setor" list="registered-person-courses" maxLength={100} />
                <datalist id="registered-person-courses">
                  {institution.courses.map(course => <option key={course} value={course} />)}
                </datalist>
              </> : <SelectField
                name="course"
                label="Curso ou setor"
                options={person?.course && !(courses as readonly string[]).includes(person.course) ? [...courses, person.course] : courses}
              />}
              <TextField name="period" label="Período (para discentes)" type="number" min={1} max={20} inputMode="numeric" />
              <TextField name="email" label="E-mail institucional" type="email" maxLength={150} />
              <TextField name="personal" label="E-mail pessoal" type="email" maxLength={150} />
              <TextField name="phone" label="Telefone / WhatsApp" type="tel" maxLength={30} />
              <SelectField name="employment" label="Situação profissional (egressos)" options={employmentOptions} />
              <TextField name="birthday" label="Data de nascimento" type="date" max={today()} />
              <TextField name="joined" label="Data de ingresso" type="date" max={today()} />
              <FormField
                name="notes"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Observações</FormLabel>
                    <FormControl>
                      <Textarea rows={3} maxLength={1500} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                name="consent"
                render={({ field }) => (
                  <FormItem className="flex items-center gap-2 sm:col-span-2">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} />
                    </FormControl>
                    <FormLabel className="font-normal">Pessoa deseja receber comunicações de relacionamento.</FormLabel>
                  </FormItem>
                )}
              />
              <Alert className="sm:col-span-2">
                <Info aria-hidden />
                <AlertDescription>
                  O e-mail pessoal permite manter o contato após o fim do vínculo institucional. Preencha pelo menos um e-mail.
                </AlertDescription>
              </Alert>
              {save.error && (
                <Alert variant="destructive" className="sm:col-span-2" role="alert">
                  <AlertDescription>{save.error.message}</AlertDescription>
                </Alert>
              )}
            </div>
            <DialogFooter className="border-t p-4 sm:px-6">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending && <Loader2 className="animate-spin" aria-hidden />} Salvar cadastro
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
