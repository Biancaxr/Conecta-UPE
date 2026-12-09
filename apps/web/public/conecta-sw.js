const CACHE = "upe-conecta-static-v3";
const ROOT = new URL("./", self.location.href).pathname;
const SHELL = ROOT + "index.html";
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const response = await fetch(SHELL, { cache: "reload" });
      if (!response.ok) throw Error("shell unavailable");
      await cache.put(SHELL, response.clone());
      // O manifesto de build lista só arquivos estáticos, incluindo módulos carregados sob demanda.
      const buildResponse = await fetch(ROOT + "asset-manifest.json", {
        cache: "reload",
      });
      if (!buildResponse.ok) throw Error("asset manifest unavailable");
      const build = await buildResponse.json();
      const files = Object.values(build).flatMap((entry) => [
        entry.file,
        ...(entry.css || []),
        ...(entry.assets || []),
      ]);
      const urls = [...new Set(files)]
        .filter(
          (file) =>
            typeof file === "string" &&
            /^assets\/[^?#]+\.(?:js|css|woff2?|png|svg)$/.test(file),
        )
        .map((file) => ROOT + file);
      await cache.addAll([
        ...urls,
        ROOT + "conecta-icon-192.png",
        ROOT + "conecta-icon-512.png",
        ROOT + "upe-colorido.png",
        ROOT + "upe-negativo.png",
      ]);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (
          (key.startsWith("upe-conecta-static-") ||
            key.startsWith("upe-central-public-")) &&
          key !== CACHE
        )
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const request = event.request,
    url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/")
  )
    return;
  const asset =
    ((url.pathname.startsWith(ROOT + "assets/") ||
      url.pathname.startsWith(ROOT + "academico/assets/")) &&
      /\.(?:js|css|woff2?)$/.test(url.pathname)) ||
    /^conecta-icon-(192|512)\.png$/.test(url.pathname.slice(ROOT.length)) ||
    [
      "upe-colorido.png",
      "upe-negativo.png",
      "academico/upe-colorido.png",
      "academico/upe-negativo.png",
    ].includes(url.pathname.slice(ROOT.length));
  if (asset) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE),
          cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      })(),
    );
    return;
  }
  // Navegações usam a rede; só o HTML estático genérico é fallback. Nunca guarda URLs privadas ou APIs.
  if (request.mode === "navigate" && url.pathname.startsWith(ROOT)) {
    const shell = url.pathname.startsWith(ROOT + "academico/")
      ? ROOT + "academico/index.html"
      : SHELL;
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (
            response.ok &&
            response.headers.get("Content-Type")?.includes("text/html")
          ) {
            const copy = response.clone();
            event.waitUntil(
              caches.open(CACHE).then((cache) => cache.put(shell, copy)),
            );
          }
          return response;
        })
        .catch(
          async () =>
            (await caches.match(shell)) ||
            new Response("Sem conexão. Tente novamente com internet.", {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-8" },
            }),
        ),
    );
  }
});
