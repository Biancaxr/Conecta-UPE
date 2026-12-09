import { chromium, webkit, devices, expect } from "@playwright/test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
const origin = process.env.PWA_URL || "http://127.0.0.1:4173";
if (new URL(origin).hostname !== "127.0.0.1")
  throw Error(
    "Este verificador usa sessões temporárias apenas no Docker local em 127.0.0.1.",
  );
const results = [];
for (const [name, engine, device] of [
  ["chrome-notebook", chromium, { viewport: { width: 1366, height: 650 } }],
  ["chrome-android", chromium, devices["Pixel 7"]],
  ["webkit-iphone", webkit, devices["iPhone 13"]],
]) {
  const browser = await engine.launch(
      engine === chromium ? { channel: "chrome" } : {},
    ),
    ctx = await browser.newContext({
      ...device,
      locale: "pt-BR",
      reducedMotion: "reduce",
    }),
    page = await ctx.newPage();
  let token;
  try {
    await page.goto(origin + "/inicio");
    await expect(
      page.getByRole("heading", { name: /Gente conectada/ }),
    ).toBeVisible();
    await page
      .getByRole("link", { name: "Entrar no CRM", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Acesse o Conecta" }),
    ).toBeVisible();
    await page
      .getByRole("link", { name: "Voltar para a página inicial do CRM" })
      .click();
    await expect(
      page.getByRole("heading", { name: /Gente conectada/ }),
    ).toBeVisible();
    await page.goto(origin + "/entrar");
    await expect(
      page.getByRole("link", { name: "Voltar para a página inicial do CRM" }),
    ).toHaveAttribute("href", "/inicio");
    for (const path of ["/inicio", "/entrar", "/central/", "/academico/"]) {
      await page.goto(origin + path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: `test-results/pwa/${name}-${path.replaceAll("/", "")}.png`,
        fullPage: true,
        scale: "css",
      });
    }
    await page.goto(origin + "/central/");
    if (name === "webkit-iphone") {
      await expect(
        page.getByRole("button", { name: "Adicionar à tela de início" }),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Adicionar à tela de início" })
        .click();
      await expect(
        page.getByText("No Safari, abra Compartilhar", { exact: false }),
      ).toBeVisible();
    }
    await page.evaluate(() =>
      Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_, reject) =>
          setTimeout(
            () => reject(Error("service worker readiness timeout")),
            15000,
          ),
        ),
      ]),
    );
    await page.reload();
    const manifest = await (
      await page.request.get(origin + "/central.webmanifest")
    ).json();
    expect(manifest.name).toBe("UPE Conecta");
    expect(manifest.scope).toBe("/");
    expect(manifest.start_url).toBe("/inicio");
    expect(manifest.display).toBe("standalone");
    // Sessão temporária de QA, sem alterar credenciais ou registros acadêmicos.
    const code = `import {pool,closeDatabase} from '@crm/database';import {createSession} from './apps/api/src/auth/session.js';const {rows:[u]}=await pool.query("SELECT id FROM users WHERE role='admin' AND status='active' ORDER BY created_at LIMIT 1");process.stdout.write(await createSession(u,{headers:{'user-agent':'pwa-readonly-verification'},ip:'127.0.0.1'}));await closeDatabase();`;
    const issued = spawnSync(
      "docker",
      [
        "compose",
        "exec",
        "-T",
        "api",
        "node",
        "--input-type=module",
        "-e",
        code,
      ],
      { encoding: "utf8" },
    );
    if (issued.status !== 0) throw Error("temporary QA session unavailable");
    token = issued.stdout.trim();
    await ctx.addCookies([
      {
        name: "crm_session",
        value: token,
        domain: "127.0.0.1",
        path: "/api",
        httpOnly: true,
        sameSite: "Strict",
      },
    ]);
    await page.goto(origin + manifest.start_url);
    await expect(
      page.getByRole("heading", { name: /Gente conectada/ }),
    ).toBeVisible();
    await page
      .getByRole("link", { name: "Entrar no CRM", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Início", exact: true }),
    ).toBeVisible();
    for (const path of ["/central-equipe", "/avisos", "/comunidade"]) {
      await page.goto(origin + path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        name + path,
      ).toBe(true);
    }
    await page.request.post(origin + "/api/v1/auth/logout");
    token = undefined;
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto(origin + "/entrar");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await expect(
      page.getByRole("heading", { name: "Acesse o Conecta" }),
    ).toBeVisible();
    await page.getByLabel("Senha", { exact: true }).focus();
    await page
      .getByRole("link", { name: "Voltar para a página inicial do CRM" })
      .scrollIntoViewIfNeeded();
    await page.goto(origin + "/central/");
    await page
      .getByRole("textbox", { name: "Mensagem", exact: true })
      .fill("Texto preservado durante falta de conexão");
    await ctx.setOffline(true);
    await expect(
      page.getByText("Sem conexão. Login, consultas", { exact: false }),
    ).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: "Mensagem", exact: true }),
    ).toHaveValue("Texto preservado durante falta de conexão");
    await ctx.setOffline(false);
    const cached = await page.evaluate(async () => {
      const out = [];
      for (const k of await caches.keys())
        for (const r of await (await caches.open(k)).keys()) out.push(r.url);
      return out;
    });
    expect(
      cached.some(
        (url) => url.includes("/api/") || url.includes("/acompanhar"),
      ),
    ).toBe(false);
    expect(cached.some((url) => url.includes("/assets/"))).toBe(true);
    await ctx.setOffline(true);
    await page.goto(origin + "/inicio");
    await expect(page.getByRole("heading",{name:/Gente conectada/})).toBeVisible();
    await page.goto(origin + "/entrar");
    await expect(page.getByRole("heading",{name:"Ambiente indisponível"})).toBeVisible();
    await ctx.setOffline(false);
    await page.goto(origin + "/academico/");
    await expect(page.getByRole("heading",{level:1})).toContainText("UPE Conecta");
    await ctx.setOffline(true);await page.reload();
    await expect(page.locator(".pain-pair")).toHaveCount(6);
    await ctx.setOffline(false);
    console.log(name + ": fluxos e cache aprovados");
    results.push({
      name,
      result: "passed",
      checks:
        "CRM landing/login/back/direct login/authenticated entry/modules/portrait/landscape/manifest/root SW/offline/cache isolation",
      hardware: false,
    });
  } finally {
    if (token)
      await page.request.post(origin + "/api/v1/auth/logout").catch(() => {});
    await browser.close();
  }
}
fs.writeFileSync(
  "test-results/pwa-verification.json",
  JSON.stringify(results, null, 2),
);
console.log(JSON.stringify(results, null, 2));
