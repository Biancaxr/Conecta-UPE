import type { ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useDataSource } from "@/data/source";
import { useSession } from "@/features/auth/session";
import { useInstitutionQuery } from "./context";

export function Field({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-w-0 gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}
export function Choice({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <Field id={id} label={label}>
      <Select
        value={value || "__none__"}
        onValueChange={(v) => onChange(v === "__none__" ? "" : v)}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem
              key={o.value || "__none__"}
              value={o.value || "__none__"}
            >
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
export function Feedback({ error }: { error?: Error | null }) {
  return error ? (
    <Alert variant="destructive">
      <AlertDescription>{error.message}</AlertDescription>
    </Alert>
  ) : null;
}
export function QueryState({
  pending,
  error,
  empty = false,
}: {
  pending: boolean;
  error?: Error | null;
  empty?: boolean;
}) {
  const source = useDataSource();
  if (source !== "api")
    return (
      <Alert>
        <AlertDescription>
          Este espaço usa registros compartilhados. Entre no ambiente
          institucional para consultar e cadastrar dados. Os dados fictícios do
          modo demonstração permanecem nos módulos existentes.
        </AlertDescription>
      </Alert>
    );
  return error ? (
    <Feedback error={error} />
  ) : pending ? (
    <div role="status" aria-label="Carregando registros">
      <Skeleton className="h-40 w-full" />
    </div>
  ) : empty ? (
    <div className="rounded-xl border border-dashed bg-card p-8 text-center text-muted-foreground">
      Nenhum registro neste contexto. Cadastre dados para começar.
    </div>
  ) : null;
}
export function useInstitutionRole() {
  const s = useSession();
  const role = s.data?.mode === "authenticated" ? s.data.user.role : "viewer";
  return {
    role,
    canEdit: role === "admin" || role === "manager",
    admin: role === "admin",
  };
}
export interface Owner {
  id: string;
  name: string;
  department: string;
}
export function useOwners(unitId?: string) {
  return useInstitutionQuery<{ items: Owner[] }>(
    "owners",
    unitId ? { unitId } : {},
  );
}
export const iso = (date?: string | null) => date?.slice(0, 10) || "";
export const displayDate = (date?: string | null) =>
  date
    ? new Date(iso(date) + "T12:00:00").toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "short",
      })
    : "Sem prazo";
