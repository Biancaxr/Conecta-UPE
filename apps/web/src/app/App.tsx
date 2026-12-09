import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import { RouterProvider } from "react-router";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthGate } from "@/features/auth/AuthGate";
import { router } from "./router";
import { lazy, Suspense } from "react";
import { PwaExperience } from "@/features/pwa/PwaExperience";
const LandingPage = lazy(() => import("@/features/landing/LandingPage"));
const PublicCentral = lazy(() => import("@/features/central/PublicCentral"));
const PresentationRedirect = lazy(
  () => import("@/features/landing/PresentationRedirect"),
);

/** Sessão expirada ou encerrada (desativação, senha redefinida): volta para o login. */
const onApiError = (error: unknown) => {
  if (error instanceof ApiError && error.status === 401)
    void queryClient.invalidateQueries({ queryKey: ["session"] });
};

const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: onApiError }),
  mutationCache: new MutationCache({ onError: onApiError }),
  defaultOptions: {
    mutations: { networkMode: "always", retry: false },
    queries: {
      networkMode: "always",
      retry: (count, error) =>
        !(error instanceof ApiError && error.status < 500) && count < 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={300}>
        {/^\/(?:novo\/)?inicio\/?$/.test(window.location.pathname) ? <Suspense fallback={<p>Carregando…</p>}><LandingPage /></Suspense> : /^\/(?:novo\/)?apresentacao(?:\/dores)?\/?$/.test(
          window.location.pathname,
        ) ? (
          <Suspense fallback={<p role="status">Carregando apresentação…</p>}>
            <PresentationRedirect />
          </Suspense>
        ) : /^\/(?:novo\/)?central(?:\/|$)/.test(window.location.pathname) ? (
          <Suspense fallback={<p role="status">Carregando Central…</p>}>
            <PublicCentral />
          </Suspense>
        ) : (
          <AuthGate>
            <RouterProvider router={router} />
          </AuthGate>
        )}
        <PwaExperience />
        <Toaster position="bottom-right" />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
