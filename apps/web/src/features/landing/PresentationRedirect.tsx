import { useEffect } from "react";
export function presentationHref(pains = false) {
  const configured = import.meta.env.VITE_PRESENTATION_URL;
  const url = new URL(configured || window.location.origin);
  if (!configured) {
    url.port = "4180";
    url.pathname = "/";
  }
  if (!url.pathname.endsWith("/")) url.pathname += "/";
  if (pains) url.pathname += "dores";
  url.hash = window.location.hash;
  return url.href;
}
export default function PresentationRedirect() {
  const url = presentationHref(window.location.pathname.includes("/dores"));
  useEffect(() => {
    window.location.replace(url);
  }, [url]);
  return (
    <main className="p-8">
      <p>Abrindo o site de apresentação.</p>
      <a className="underline" href={url}>
        Abrir apresentação em endereço separado
      </a>
    </main>
  );
}
