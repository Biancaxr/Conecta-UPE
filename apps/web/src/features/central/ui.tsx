import { useId, type ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import {Button as UiButton} from '@/components/ui/button';
export function WrapButton(props:React.ComponentProps<typeof UiButton>){return <UiButton {...props} className={`h-auto min-h-10 max-w-full whitespace-normal [overflow-wrap:anywhere] ${props.className||''}`}/>;}
import { Input } from "@/components/ui/input";
export const mailLabels: Record<string, string> = {
  pending: "Aguardando envio",
  processing: "Em envio",
  test: "Registrado em teste · sem envio externo",
  accepted: "Aceito pelo servidor · entrega não confirmada",
  transient: "Falha temporária",
  failed: "Falha definitiva",
  unknown: "Resultado incerto · verificar provedor",
  skipped: "Ignorado",
};
export interface MailStatus {
  mode: string;
  ready: boolean;
  missing: string[];
  smtpMissing: string[];
  from: string;
  external: boolean;
}
export function Panel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardContent className="space-y-4 py-5">
        <h2 className="text-lg font-semibold">{title}</h2>
        {children}
      </CardContent>
    </Card>
  );
}
export function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  const id = useId();
  return (
    <div className="grid min-w-0 gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        className="min-h-10 min-w-0 rounded border bg-background px-3"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
export function TextField({
  label,
  value,
  onChange,
  type = "text",
  required = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
}) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <Input
        id={id}
        type={type}
        value={value}
        required={required}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
