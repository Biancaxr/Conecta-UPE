import { test, expect, type Page } from "@playwright/test";
import {
  expectNoHorizontalOverflow,
  expectNoSeriousA11yViolations,
} from "./helpers";
test.skip(!process.env.E2E_STACK_URL, "Exige Docker com banco e worker.");
test.use({ baseURL: process.env.E2E_STACK_URL });
test.describe.configure({ mode: "serial" });
async function login(page: Page) {
  await page.goto("/entrar");
  await page
    .getByLabel("E-mail institucional")
    .fill(process.env.E2E_ADMIN_EMAIL!);
  await page
    .getByLabel("Senha", { exact: true })
    .fill(process.env.E2E_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Entrar no ambiente" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Início", exact: true }),
  ).toBeVisible();
}
test("Central sem login, PWA offline, protocolo, link privado, fila e resposta por e-mail de teste", async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 375, height: 850 });
  await page.goto("/central/");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Central de Dúvidas",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Acesse o Conecta" }),
  ).toHaveCount(0);
  await page.getByLabel("Nome", { exact: true }).fill("Ana Estudante");
  await page
    .getByLabel("E-mail para resposta")
    .fill("ana.central@example.test");
  await page
    .getByRole("textbox", { name: "Mensagem", exact: true })
    .fill("Como acompanhar minha matrícula?");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.context().setOffline(true);
  await expect(
    page.getByText("Você está sem conexão.", { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Mensagem", exact: true })).toHaveValue(
    "Como acompanhar minha matrícula?",
  );
  await expect(
    page.getByRole("button", { name: "Enviar dúvida e gerar protocolo" }),
  ).toBeDisabled();
  await page.context().setOffline(false);
  await expect(
    page.getByRole("button", { name: "Enviar dúvida e gerar protocolo" }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "Enviar dúvida e gerar protocolo" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Dúvida recebida" }),
  ).toBeVisible();
  const protocol = await page.getByText(/^Protocolo UPE-/).textContent();
  const tracking = await page
    .getByRole("link", { name: "Abrir link privado do comprovante de teste" })
    .getAttribute("href");
  expect(tracking).toContain("/central/acompanhar#");
  await page
    .getByRole("link", { name: "Abrir link privado do comprovante de teste" })
    .click();
  await expect(page.getByText(protocol!, { exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectNoSeriousA11yViolations(page, "Central pública mobile");
  const staffContext = await browser.newContext();
  const staff = await staffContext.newPage();
  await login(staff);
  await staff.goto("/central-equipe");
  await staff.getByRole("button", { name: /Ana Estudante/ }).click();
  await staff
    .getByLabel("Responsável pelo atendimento")
    .selectOption({ label: "Administrador do E2E" });
  await staff
    .getByLabel("Resposta por e-mail")
    .fill("Matrícula conferida pela equipe.");
  await staff.getByLabel("Situação do atendimento").selectOption("resolved");
  await staff
    .getByRole("button", { name: "Salvar atendimento e enfileirar resposta" })
    .click();
  await expect(
    staff.getByText("Alteração salva.", { exact: true }),
  ).toBeVisible();
  await expect(staff.locator('dl')).toContainText('Matrícula conferida pela equipe.');
  await expect(staff.locator('dl')).toContainText('Respondido');
  await expect(staff.locator('dl')).toContainText('Administrador do E2E');
  await expect(staff.locator('dl')).toContainText('Como acompanhar minha matrícula?');
  await page.reload();
  await expect(
    page.getByText("Matrícula conferida pela equipe.", { exact: true }),
  ).toBeVisible();
  await expect
    .poll(
      async () => {
        
        return staff
          .getByText("Registrado em teste · sem envio externo", {
            exact: false,
          })
          .count();
      },
      { timeout: 20000 },
    )
    .toBeGreaterThan(0);
  await expect(
    staff.getByRole("img", { name: "QR Code para abrir a Central de Dúvidas" }),
  ).toBeVisible();
  const download = staff.waitForEvent("download");
  await staff.getByRole("link", { name: "Baixar QR em PNG" }).click();
  expect((await download).suggestedFilename()).toBe("central-duvidas-upe.png");
  const cached = await page.evaluate(async () => {
    const keys = await caches.keys();
    const urls = [];
    for (const k of keys)
      for (const req of await (await caches.open(k)).keys()) urls.push(req.url);
    return urls;
  });
  expect(
    cached.some((url) => url.includes("/api/") || url.includes("/acompanhar")),
  ).toBe(false);
  await staffContext.close();
});
test("avisos usam vínculos, revisão final, remetente configurável e resultados individuais em teste", async ({
  page,
}) => {
  test.setTimeout(120000);
  await login(page);
  await page.goto("/avisos");
  await page
    .getByLabel("Nome do aviso", { exact: true })
    .fill("Aviso acadêmico por vínculo");
  await page.getByLabel("Assunto do e-mail").fill("Orientação para estudantes");
  await page
    .getByRole("textbox", { name: "Mensagem", exact: true })
    .fill("Olá, {{primeiro_nome}}. Confira a orientação do semestre.");
  await page
    .getByRole("button", { name: "Carregar prévia de destinatários" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Pessoas e exclusões" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Revisar público final" }).click();
  await page.getByLabel(/Confirmo o público final de/).check();
  await page
    .getByRole("button", { name: "Confirmar e programar aviso" })
    .click();
  await expect(
    page.getByText("Aviso aprovado e programado.", { exact: false }),
  ).toBeVisible();
  await expect
    .poll(
      async () =>
        page
          .getByText("Registrado em teste · sem envio externo", {
            exact: false,
          })
          .count(),
      { timeout: 30000 },
    )
    .toBeGreaterThan(0);
  await page
    .getByLabel("E-mail de teste autorizado")
    .fill("teste-autorizado@example.test");
  await page
    .getByRole("button", { name: "Enfileirar e-mail de teste" })
    .click();
  await expect(
    page.getByText("Mensagem de teste colocada na fila.", { exact: false }),
  ).toBeVisible();
  await page.setViewportSize({ width: 375, height: 850 });
  await expectNoHorizontalOverflow(page);
  await expectNoSeriousA11yViolations(page, "Avisos por e-mail");
});
