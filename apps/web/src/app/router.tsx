import { lazy } from "react";
import { createBrowserRouter, Navigate, useSearchParams } from "react-router";
import RouteError from "@/features/RouteError";
import { AppShell } from "@/features/shell/AppShell";

// Cada tela é carregada sob demanda para manter o pacote inicial pequeno.
const HomePage = lazy(() => import("@/features/home/HomePage"));
const ReferencePage = lazy(() => import("@/features/reference/ReferencePage"));
const PeoplePage = lazy(() => import("@/features/people/PeoplePage"));
const TeamPage = lazy(() => import("@/features/team/TeamPage"));
const ProfilePage = lazy(() => import("@/features/profile/ProfilePage"));
const TasksPage = lazy(() => import("@/features/operations/TasksPage"));
const SupportPage = lazy(() => import("@/features/operations/SupportPage"));
const NoticesPage = lazy(() => import("@/features/operations/NoticesPage"));
const CalendarPage = lazy(() => import("@/features/operations/CalendarPage"));
const NotFound = lazy(() => import("@/features/NotFound"));
const PreparingPage = lazy(() => import("@/features/PreparingPage"));
const CampaignsPage = lazy(() => import("@/features/campaigns/CampaignsPage"));
const RadarPage = lazy(() => import("@/features/institution/RadarPage"));
const IndicatorsPage = lazy(
  () => import("@/features/institution/IndicatorsPage"),
);
const AudiencePage = lazy(() => import("@/features/institution/AudiencePage"));
const ExtensionPage = lazy(
  () => import("@/features/institution/ExtensionPage"),
);
const AutomationsPage = lazy(
  () => import("@/features/institution/AutomationsPage"),
);
const SettingsPage = lazy(() => import("@/features/institution/SettingsPage"));
const JourneysPage = lazy(() => import("@/features/institution/JourneysPage"));
const DemoPage = lazy(() => import("@/features/demo/DemoPage"));
function RetiredHistoryRoute() {
  const [params] = useSearchParams();
  const record = params.get("registro");
  return (
    <Navigate
      to={
        "/processos" + (record ? "?processo=" + encodeURIComponent(record) : "")
      }
      replace
    />
  );
}
const NoticesMailPage = lazy(
  () => import("@/features/central/NoticesMailPage"),
);
const CentralTeamPage = lazy(
  () => import("@/features/central/CentralTeamPage"),
);
const AcademicPortalPage = lazy(
  () => import("@/features/central/AcademicPortalPage"),
);

export const router = createBrowserRouter(
  [
    {
      element: <AppShell />,
      children: [
        {
          // Rota sem caminho só para capturar erros das telas sem perder o menu.
          errorElement: <RouteError />,
          children: [
            { index: true, element: <HomePage /> },
            { path: "entrar", element: <Navigate to="/" replace /> },
            { path: "demonstracao", element: <DemoPage /> },
            { path: "historico", element: <RetiredHistoryRoute /> },
            { path: "avisos", element: <NoticesMailPage /> },
            { path: "central-equipe", element: <CentralTeamPage /> },
            { path: "orientacao", element: <AcademicPortalPage /> },
            { path: "radar", element: <RadarPage /> },
            { path: "indicadores", element: <IndicatorsPage /> },
            { path: "oportunidades", element: <AudiencePage /> },
            { path: "segmentos", element: <AudiencePage segments /> },
            { path: "extensao", element: <ExtensionPage /> },
            { path: "automacoes", element: <AutomationsPage /> },
            { path: "ajustes", element: <SettingsPage /> },
            { path: "jornadas", element: <JourneysPage /> },
            { path: "comunidade", element: <PeoplePage /> },
            { path: "equipe", element: <TeamPage /> },
            { path: "perfil", element: <ProfilePage /> },
            { path: "processos", element: <TasksPage /> },
            { path: "atendimento", element: <SupportPage /> },
            { path: "canal", element: <NoticesPage /> },
            { path: "calendario", element: <CalendarPage /> },
            { path: "campanhas", element: <CampaignsPage /> },
            { path: "referencia", element: <ReferencePage /> },
            { path: "em-preparacao/:module", element: <PreparingPage /> },
            { path: "*", element: <NotFound /> },
          ],
        },
      ],
    },
  ],
  // O app novo é publicado em /novo/ durante a convivência.
  { basename: import.meta.env.BASE_URL.replace(/\/$/, "") || "/" },
);
