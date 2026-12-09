import type { ReactNode } from 'react';

/** Cabeçalho padrão das telas: rótulo, título, descrição e ações. */
export function PageHeader({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-2">
        <p className="text-xs font-semibold tracking-[0.16em] text-muted-foreground">{eyebrow}</p>
        <h1 className="text-3xl font-bold md:text-4xl">{title}</h1>
        <p className="max-w-2xl text-base text-muted-foreground">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
