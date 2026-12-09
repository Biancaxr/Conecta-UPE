import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useOutlet } from "react-router";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Skeleton } from "@/components/ui/skeleton";
import { useSession } from "@/features/auth/session";
import { InstitutionProvider, useInstitution } from "@/features/institution/context";
import { CommandMenu, useCommandShortcut } from "./CommandMenu";
import { legacyHref, legacyOnlyRoutes, modules } from "./modules";
import { ProfileSheet } from "./ProfileSheet";
import { ProfileSheetContext } from "./profile-sheet-context";
import { Topbar } from "./Topbar";

/** Endereços antigos (/novo/#people) levam à tela nova, ou ao app atual se ela ainda não existe. */
function useLegacyHashRedirect() {
  const navigate = useNavigate();
  useEffect(() => {
    const redirect = () => {
      const hash = window.location.hash.slice(1);
      if (hash && legacyOnlyRoutes[hash])
        return void navigate(legacyOnlyRoutes[hash], { replace: true });
      const target = hash ? modules.find((m) => m.legacy === hash) : undefined;
      if (!target) return;
      if (target.path) navigate(target.path, { replace: true });
      else window.location.replace(legacyHref(target));
    };
    redirect();
    window.addEventListener("hashchange", redirect);
    return () => window.removeEventListener("hashchange", redirect);
  }, [navigate]);
}

function PageFallback() {
  return (
    <div className="space-y-4" role="status" aria-label="Carregando">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-5 w-96 max-w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

function AnimatedOutlet() {
  const location = useLocation();
  const {unitId}=useInstitution();
  const outlet = useOutlet();
  const reduce = useReducedMotion();
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={location.pathname+unitId}
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
        transition={{ duration: reduce ? 0 : 0.18, ease: [0.2, 0, 0, 1] }}
      >
        <Suspense fallback={<PageFallback />}>{outlet}</Suspense>
      </motion.div>
    </AnimatePresence>
  );
}

export function AppShell() {
  const [commandsOpen, setCommandsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileOpener, setProfileOpener] = useState<HTMLElement | null>(null);
  const setProfile = useCallback(
    (open: boolean, opener?: HTMLElement | null) => {
      if (open)
        setProfileOpener(
          opener ?? (document.activeElement as HTMLElement | null),
        );
      setProfileOpen(open);
    },
    [],
  );
  const toggleCommands = useCallback(
    (fn: (open: boolean) => boolean) => setCommandsOpen(fn),
    [],
  );
  useCommandShortcut(toggleCommands);
  useLegacyHashRedirect();

  const session = useSession();
  const demo = session.data?.mode === "demo";

  // Ao trocar de página, o foco vai para o conteúdo (leitores de tela anunciam a nova página).
  const { pathname } = useLocation();
  // Compara com a página anterior (e não com "primeira execução"), porque o StrictMode roda efeitos duas vezes.
  const mainRef = useRef<HTMLElement>(null);
  const previousPath = useRef(pathname);
  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <ProfileSheetContext.Provider
      value={{ open: profileOpen, setOpen: setProfile, opener: profileOpener }}
    >
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-background px-4 py-2 shadow-md focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Ir para o conteúdo
      </a>
      <InstitutionProvider>
        <div className="flex min-h-dvh min-w-0 flex-col">
          <Topbar onOpenCommands={() => setCommandsOpen(true)} />
          <main
            id="main"
            ref={mainRef}
            tabIndex={-1}
            className="flex-1 px-4 py-6 outline-none md:px-8 md:py-8"
          >
            <div className="mx-auto w-full max-w-[1320px]">
              <AnimatedOutlet />
            </div>
          </main>
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-4 text-xs text-muted-foreground md:px-8">
            <span>UPE Conecta · Relacionamento e gestão acadêmica.</span>
            {demo && (
              <span className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-warning" aria-hidden />{" "}
                Ambiente de demonstração
              </span>
            )}
          </footer>
        </div>
        <CommandMenu open={commandsOpen} onOpenChange={setCommandsOpen} />
        <ProfileSheet />
      </InstitutionProvider>
    </ProfileSheetContext.Provider>
  );
}
