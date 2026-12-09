import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/app/PageHeader";
import { apiJson } from "@/lib/api";
import { useInstitution, useInstitutionMutation } from "./context";
import { Choice, Field, Feedback, useInstitutionRole } from "./ui";

export default function SettingsPage() {
  const { units, unitId, courses } = useInstitution(),
    { admin, canEdit } = useInstitutionRole(),
    mutation = useInstitutionMutation();
  const users = useQuery({
    queryKey: ["users", "unit-access"],
    queryFn: () =>
      apiJson<{
        items: Array<{
          id: string;
          name: string;
          status: string;
          role: string;
        }>;
      }>("/v1/users"),
    enabled: admin,
  });
  const [name, setName] = useState(""),
    [course, setCourse] = useState(""),
    [target, setTarget] = useState(""),
    [userId, setUser] = useState(""),
    [allowed, setAllowed] = useState("true");
  const [message, setMessage] = useState("");
  const submit = (e: FormEvent, kind: "unit" | "course" | "access") => {
    e.preventDefault();
    setMessage("");
    mutation.mutate(
      {
        path:
          kind === "unit"
            ? "/v1/institution/units"
            : kind === "course"
              ? "/v1/institution/courses"
              : `/v1/institution/units/${target}/access`,
        body:
          kind === "unit"
            ? { name }
            : kind === "course"
              ? { unitId, name: course }
              : { userId, allowed: allowed === "true" },
      },
      {
        onSuccess: () => {
          setMessage(
            kind === "unit"
              ? "Unidade cadastrada."
              : kind === "course"
                ? "Curso cadastrado."
                : "Permissão atualizada no servidor.",
          );
          setName("");
          setCourse("");
        },
      },
    );
  };
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="CONTEXTO E GOVERNANÇA"
        title="Ajustes"
        description="Cadastre nomes reais e conceda acesso às unidades. O diretório principal permanece institucional e compartilhado."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-4 pt-6">
            <Building2 className="text-primary" aria-hidden />
            <h2 className="text-lg font-semibold">
              Unidades que você pode consultar
            </h2>
            <ul className="space-y-2">
              {units.map((u) => (
                <li key={u.id} className="rounded-lg border p-3 text-sm">
                  {u.name}
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {u.is_default
                      ? "Diretório institucional compartilhado"
                      : "Históricos e recursos com permissão por unidade"}
                  </span>
                </li>
              ))}
            </ul>
            {admin && (
              <form
                className="space-y-3 border-t pt-4"
                onSubmit={(e) => submit(e, "unit")}
              >
                <Field
                  id="unit-name"
                  label="Nome real do campus, unidade ou setor"
                >
                  <Input
                    id="unit-name"
                    required
                    maxLength={100}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </Field>
                <Button disabled={mutation.isPending}>Cadastrar unidade</Button>
              </form>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-4 pt-6">
            <h2 className="text-lg font-semibold">
              Cursos e setores cadastrados
            </h2>
            <p className="text-xs text-muted-foreground">
              Os nomes do cadastro principal também aparecem nas sugestões.
            </p>
            <ul className="max-h-56 space-y-2 overflow-y-auto">
              {courses.map((c) => (
                <li className="rounded-lg border p-3 text-sm" key={c}>
                  {c}
                </li>
              ))}
            </ul>
            {canEdit && (
              <form
                className="space-y-3 border-t pt-4"
                onSubmit={(e) => submit(e, "course")}
              >
                <Field id="course-name" label="Nome do curso ou setor">
                  <Input
                    id="course-name"
                    required
                    maxLength={100}
                    value={course}
                    onChange={(e) => setCourse(e.target.value)}
                  />
                </Field>
                <Button disabled={mutation.isPending}>
                  Cadastrar curso ou setor
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
        {admin && (
          <Card className="lg:col-span-2">
            <CardContent className="space-y-4 pt-6">
              <ShieldCheck className="text-primary" aria-hidden />
              <h2 className="text-lg font-semibold">Acesso por unidade</h2>
              <p className="text-sm text-muted-foreground">
                Administradores consultam todas as unidades. As demais contas
                precisam de permissão para os novos históricos, projetos e
                oportunidades. A unidade institucional é compartilhada.
              </p>
              <form
                className="grid gap-4 md:grid-cols-3"
                onSubmit={(e) => submit(e, "access")}
              >
                <Choice
                  id="access-unit"
                  label="Unidade da permissão"
                  value={target}
                  onChange={setTarget}
                  options={[
                    { value: "", label: "Selecione uma unidade" },
                    ...units
                      .filter((u) => !u.is_default)
                      .map((u) => ({ value: u.id, label: u.name })),
                  ]}
                />
                <Choice
                  id="access-user"
                  label="Conta da equipe"
                  value={userId}
                  onChange={setUser}
                  options={[
                    { value: "", label: "Selecione uma conta" },
                    ...(users.data?.items ?? [])
                      .filter(
                        (u) => u.status === "active" && u.role !== "admin",
                      )
                      .map((u) => ({ value: u.id, label: u.name })),
                  ]}
                />
                <Choice
                  id="access-allowed"
                  label="Permissão de acesso"
                  value={allowed}
                  onChange={setAllowed}
                  options={[
                    { value: "true", label: "Conceder acesso" },
                    { value: "false", label: "Revogar acesso" },
                  ]}
                />
                <Button
                  className="justify-self-start"
                  disabled={!target || !userId || mutation.isPending}
                >
                  Salvar permissão
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
      <Feedback error={mutation.error || users.error} />
      {message && (
        <p
          role="status"
          className="rounded-lg bg-success/10 p-3 text-sm text-success-strong"
        >
          {message}
        </p>
      )}
    </div>
  );
}
