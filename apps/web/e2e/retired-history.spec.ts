import { test, expect } from "@playwright/test";
import { openNewApp, expectNoHorizontalOverflow } from "./helpers";
for (const width of [375, 1440])
  test(`Histórico retirado e rota antiga redirecionada em ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await openNewApp(page, "/novo/historico");
    await expect(page).toHaveURL(/\/novo\/processos$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Processos e tarefas" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Histórico", exact: true }),
    ).toHaveCount(0);
    const more = page.getByRole("button", { name: "Mais módulos" });
    if (await more.isVisible()) await more.click();
    else
      await page
        .getByRole("button", { name: "Abrir navegação", exact: true })
        .click();
    await expect(
      page.getByRole("menuitem", { name: "Histórico", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: "Histórico", exact: true }),
    ).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await page.goto("/novo/#audit");
    await expect(page).toHaveURL(/\/novo\/processos$/);
  });
