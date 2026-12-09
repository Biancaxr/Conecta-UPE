import { Link, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { modules } from "@/features/shell/modules";

export default function PreparingPage() {
  const { module } = useParams();
  const name =
    modules.find((item) => item.legacy === module)?.label ?? "Módulo";
  return (
    <div className="space-y-4 py-12 text-center">
      <h1 className="text-3xl font-bold">{name}</h1>
      <p className="text-muted-foreground">
        Este módulo está em preparação. Os demais módulos continuam disponíveis
        no menu.
      </p>
      <Button asChild>
        <Link to="/">Voltar ao início</Link>
      </Button>
    </div>
  );
}
