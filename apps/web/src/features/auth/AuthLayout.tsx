import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { DotPattern } from '@/components/magic/dot-pattern';

/** Moldura das telas de acesso: painel institucional à esquerda, conteúdo à direita. */
export function AuthLayout({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <main className="grid min-h-dvh place-items-center bg-background p-4 md:p-8">
      <motion.div
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.3, ease: [0.2, 0, 0, 1] }}
        className="grid w-full max-w-5xl overflow-hidden rounded-xl border bg-card shadow-lg md:min-h-[600px] md:grid-cols-[1.05fr_0.95fr]"
      >
        <section className="relative isolate flex flex-col justify-between gap-6 overflow-hidden bg-sidebar p-8 sm:gap-10 text-sidebar-foreground md:p-12">
          <DotPattern
            width={22}
            height={22}
            cr={1.1}
            className="-z-10 text-sidebar-foreground/25 [mask-image:radial-gradient(420px_circle_at_75%_20%,white,transparent)]"
          />
          <img src={`${import.meta.env.BASE_URL}upe-negativo.png`} alt="Universidade de Pernambuco" className="h-12 w-auto self-start" />
          <div className="space-y-4">
            <p className="text-xs font-semibold tracking-[0.18em] text-sidebar-foreground/80">RELACIONAMENTO INSTITUCIONAL</p>
            <h1 className="text-3xl font-bold text-sidebar-primary md:text-4xl">Conexões que acompanham toda a jornada.</h1>
            <p className="hidden max-w-md text-base sm:block">
              Um ambiente seguro para organizar vínculos, processos e comunicações da comunidade acadêmica.
            </p>
          </div>
          <p className="hidden items-center gap-2 text-xs sm:flex">
            <span className="size-2 rounded-full bg-sidebar-indicator" aria-hidden /> UPE Conecta · Piloto institucional
          </p>
        </section>
        <section className="flex flex-col justify-center gap-6 p-8 md:p-12">{children}</section>
      </motion.div>
    </main>
  );
}
