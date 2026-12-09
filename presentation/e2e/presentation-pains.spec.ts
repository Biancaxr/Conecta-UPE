import { test, expect } from "@playwright/test";
import { expectNoHorizontalOverflow } from "./helpers";
for (const width of [375, 1366])
  test(`endereço compartilhado de dores em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 650 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/dores");
    await expect(page.locator(".pain-pair")).toHaveCount(6);
    await expect(page.locator("#dores")).toBeInViewport();
    await expectNoHorizontalOverflow(page);
    await expect(
      page.getByRole("link", { name: "Acessar o CRM", exact: true }),
    ).toHaveAttribute("href", /4173\/inicio$/);
  });
