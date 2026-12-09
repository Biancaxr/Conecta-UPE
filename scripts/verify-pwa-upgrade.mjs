import { chromium, expect } from "@playwright/test";
const b = await chromium.launch({ channel: "chrome" }),
  ctx = await b.newContext(),
  p = await ctx.newPage(),
  origin = "http://127.0.0.1:4173";
try {
  await p.goto(origin + "/central-icon-192.png");
  await p.evaluate(async () => {
    const old = await navigator.serviceWorker.register("/central-sw.js", {
      scope: "/central/",
    });
    if (!old.active)
      await new Promise((resolve) => {
        old.installing.addEventListener("statechange", () => {
          if (old.active) resolve();
        });
      });
  });
  await expect
    .poll(() =>
      p.evaluate(async () =>
        (await navigator.serviceWorker.getRegistrations()).some((r) =>
          r.scope.endsWith("/central/"),
        ),
      ),
    )
    .toBe(true);
  await p.goto(origin + "/inicio");
  await expect(
    p.getByRole("heading", { name: /Gente conectada/ }),
  ).toBeVisible();
  await expect
    .poll(() =>
      p.evaluate(async () =>
        (await navigator.serviceWorker.getRegistrations()).map((r) => ({
          scope: r.scope,
          script: r.active?.scriptURL,
        })),
      ),
    )
    .toEqual([{ scope: origin + "/", script: origin + "/conecta-sw.js" }]);
  await p.reload();
  expect(
    await p.evaluate(() => navigator.serviceWorker.controller?.scriptURL),
  ).toBe(origin + "/conecta-sw.js");
  expect(
    await p.evaluate(async () =>
      (await caches.keys()).some((k) => k.startsWith("upe-central-public-")),
    ),
  ).toBe(false);
  console.log(
    "Migração do registro antigo da Central para o worker raiz aprovada; cache antigo retirado.",
  );
} finally {
  await b.close();
}
