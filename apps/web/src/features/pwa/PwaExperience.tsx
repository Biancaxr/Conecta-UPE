import { useEffect, useState } from "react";
type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};
export function PwaExperience() {
  const [offline, setOffline] = useState(!navigator.onLine),
    [install, setInstall] = useState<InstallEvent | null>(null),
    [installed, setInstalled] = useState(
      matchMedia("(display-mode: standalone)").matches ||
        !!(navigator as Navigator & { standalone?: boolean }).standalone,
    ),
    [help, setHelp] = useState(false);
  useEffect(() => {
    document.body.classList.toggle("crm-offline", offline);
    return () => document.body.classList.remove("crm-offline");
  }, [offline]);
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  useEffect(() => {
    const online = () => setOffline(!navigator.onLine),
      prompt = (e: Event) => {
        e.preventDefault();
        setInstall(e as InstallEvent);
      },
      done = () => {
        setInstalled(true);
        setInstall(null);
      };
    window.addEventListener("online", online);
    window.addEventListener("offline", online);
    window.addEventListener("beforeinstallprompt", prompt);
    window.addEventListener("appinstalled", done);
    if ("serviceWorker" in navigator && import.meta.env.PROD) {
      void navigator.serviceWorker
        .register(import.meta.env.BASE_URL + "conecta-sw.js", {
          scope: import.meta.env.BASE_URL,
        })
        .then(async (reg) => {
          // Retira o escopo antigo da Central apenas depois de ativar o worker completo.
          if (!reg.active)
            await new Promise<void>((resolve) => {
              const worker = reg.installing || reg.waiting;
              if (!worker) return resolve();
              worker.addEventListener("statechange", () => {
                if (worker.state === "activated") resolve();
              });
            });
          for (const old of await navigator.serviceWorker.getRegistrations())
            if (
              old.scope !== reg.scope &&
              old.active?.scriptURL.endsWith("/central-sw.js")
            )
              await old.unregister();
        })
        .catch(() => {});
    }
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", online);
      window.removeEventListener("beforeinstallprompt", prompt);
      window.removeEventListener("appinstalled", done);
    };
  }, []);
  return (
    <aside className="pwa-experience" aria-label="Instalação e conexão">
      {offline && (
        <p role="status" className="pwa-offline">
          Sem conexão. Login, consultas atualizadas, envios e alterações
          precisam de internet. Nenhuma alteração será confirmada sem resposta
          do servidor.
        </p>
      )}
      {!installed && (install || ios) && (
        <div className="pwa-install">
          {install ? (
            <button
              onClick={async () => {
                await install.prompt();
                await install.userChoice;
                setInstall(null);
              }}
            >
              Instalar UPE Conecta
            </button>
          ) : (
            <button aria-expanded={help} onClick={() => setHelp(!help)}>
              Adicionar à tela de início
            </button>
          )}
          {help && (
            <p>
              No Safari, abra Compartilhar e escolha “Adicionar à Tela de
              Início”. O ícone abre a página inicial do CRM. Você também pode
              continuar no navegador.
            </p>
          )}
        </div>
      )}
    </aside>
  );
}
