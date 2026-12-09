import { test, expect } from "@playwright/test";
import {
  expectNoHorizontalOverflow,
  expectNoSeriousA11yViolations,
  collectPageErrors,
} from "./helpers";
for (const width of [375, 800, 1366])
  test(`apresentação aberta e acessível em ${width}px`, async ({ page }) => {
    test.setTimeout(60000);
    await page.setViewportSize({ width, height: 650 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors = collectPageErrors(page);
    const requests: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/")) requests.push(r.url());
    });
    await page.goto("/");
    await expect(page.locator(".pain-pair")).toHaveCount(6);
    await expect(page.locator(".example-card")).toHaveCount(3);
    await expect(page.locator('[role="tab"],details,[inert]')).toHaveCount(0);
    await expect(page.locator(".presentation-credits")).toContainText(
      "Tarcisio Lucas",
    );
    await expect(page.locator(".presentation-credits")).toContainText(
      "Maria Bianca e Maria Leticia",
    );
    await expect(page.locator("#creditos")).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousA11yViolations(page, "apresentação");
    expect(errors).toEqual([]);
    expect(requests).toEqual([]);
    if (width === 375) {
      await page
        .locator("#dores")
        .screenshot({ path: "test-results/frames/dores-mobile.png" });
      await page.goto("/");
      await expect(page.getByRole("link",{name:"Acessar o CRM",exact:true})).toBeInViewport();
      await page.screenshot({
        path: "test-results/frames/abertura-mobile.png",
      });
    }
    if (width === 1366) {
      for (const section of await page.locator(".academic-frame").all()) {
        await section.evaluate((el) =>
          el.scrollIntoView({ block: "start", behavior: "instant" }),
        );
        const bounds = await section.boundingBox();
        expect(bounds!.height).toBeLessThanOrEqual(582);
        expect(bounds!.y).toBeGreaterThanOrEqual(68);
        expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(650);
        const id = await section.getAttribute("id");
        await page.screenshot({ path: `test-results/frames/${id}.png` });
      }
    }
  });

test("entrada tecnológica pode ser pulada e revista", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator(".conecta-intro")).toBeVisible();
  await page.screenshot({ path: "test-results/frames/entrada-animada.png" });
  await page.getByRole("button", { name: "Pular abertura" }).click();
  await expect(page.locator(".conecta-intro")).toHaveCount(0);
  await page.getByRole("button", { name: "Rever entrada" }).click();
  await expect(page.locator(".conecta-intro")).toBeVisible();
  await expect(page.locator(".conecta-intro")).toHaveCount(0, {
    timeout: 4000,
  });
  await expect(page.locator(".academic-frame")).toHaveCount(15);
});
