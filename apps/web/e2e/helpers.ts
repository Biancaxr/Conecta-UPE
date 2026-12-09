import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/** O app atual cria os dados de exemplo na primeira visita; o novo lê os mesmos dados. */
export async function seedWithLegacyApp(page: Page) {
  await page.goto('/');
  await page.waitForFunction(() => !!localStorage.getItem('upe-conecta-v1'));
}

export async function openNewApp(page: Page, path = '/novo/') {
  await seedWithLegacyApp(page);
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

/** Falha se houver violações de acessibilidade graves ou críticas. */
export async function expectNoSeriousA11yViolations(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(
    serious.map((v) => `${v.id}: ${v.help} → ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`),
    label,
  ).toEqual([]);
}

export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

export function collectPageErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

/** Lê o objeto compartilhado com o app atual. */
export function readStore(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('upe-conecta-v1')!));
}

/** Altera o objeto compartilhado (simula outra aba ou o app atual) e recarrega a página. */
export async function patchStore(page: Page, patch: string) {
  await page.evaluate((code) => {
    const s = JSON.parse(localStorage.getItem('upe-conecta-v1')!);
    new Function('s', code)(s);
    localStorage.setItem('upe-conecta-v1', JSON.stringify(s));
  }, patch);
  await page.reload();
}

/** Escolhe uma opção num Select do shadcn pelo rótulo do campo. */
export async function choose(page: Page, label: string, option: string) {
  await page.getByLabel(label, { exact: true }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}
