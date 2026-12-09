import { expect, test } from '@playwright/test';
import { collectPageErrors, expectNoHorizontalOverflow, expectNoSeriousA11yViolations, openNewApp } from './helpers';

test.describe('estrutura do app novo (modo demonstração)', () => {
  test('lê os dados compartilhados com o app atual', async ({ page }) => {
    const errors = collectPageErrors(page);
    await openNewApp(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
    await expect(page.getByText('Pessoas na comunidade', { exact: true }).locator('..')).toContainText('16');
    await expect(page.getByText('Ambiente de demonstração')).toBeVisible();
    expect(errors).toEqual([]);
  });

  for (const viewport of [
    { name: 'desktop', width: 1440, height: 900 },
    { name: 'tablet', width: 800, height: 1000 },
    { name: 'celular', width: 375, height: 812 },
  ]) {
    test(`menu e layout em ${viewport.width}px (${viewport.name})`, async ({ page }) => {
      const errors = collectPageErrors(page);
      await page.setViewportSize(viewport);
      await openNewApp(page);
      await expectNoHorizontalOverflow(page);

      await expect(page.locator('[data-slot="sidebar"]')).toHaveCount(0);
      if (viewport.width >= 1280) {
        const nav=page.getByRole('navigation',{name:'Navegação principal',exact:true});
        const link = nav.getByRole('link', { name: /Comunidade/ });
        await expect(link).toBeVisible();
        const box = (await link.boundingBox())!;
        const text = (await link.locator('span').first().boundingBox())!;
        expect(text.x + text.width).toBeLessThanOrEqual(box.x + box.width);
        await page.getByRole('button',{name:'Mais módulos'}).click();
        await expect(page.getByRole('menuitem',{name:'Equipe',exact:true})).toBeVisible();
        await page.keyboard.press('Escape');
      } else {
        await page.getByRole('button', { name: 'Abrir navegação' }).click();
        const drawer = page.getByRole('dialog');
        await expect(drawer).toBeVisible();
        const link = drawer.getByRole('link', { name: /Comunidade/ });
        // Depois da animação de entrada, o item fica inteiro dentro da tela.
        await expect(link).toBeInViewport({ ratio: 1 });
        await expect(drawer.getByRole('link',{name:'Segmentos',exact:true})).toBeVisible();
        await expect(drawer.getByRole('link',{name:'Automações',exact:true})).toBeVisible();
        await expect(page.locator('[data-slot="sheet-overlay"]')).toBeVisible();
        await expectNoSeriousA11yViolations(page, 'gaveta do menu');
        await page.keyboard.press('Escape');
        await expect(drawer).toBeHidden();
      }

      await expectNoSeriousA11yViolations(page, `início em ${viewport.width}px`);
      expect(errors).toEqual([]);
    });
  }

  test('links antigos levam aos módulos correspondentes', async ({ page }) => {
    await openNewApp(page);
    const nav = page.getByRole('navigation',{name:'Navegação principal',exact:true});
    await expect(nav.getByRole('link', { name: /Comunidade/ })).toHaveAttribute('href', '/novo/comunidade');
    await expect(nav.getByRole('link', { name: /^Início/ })).toHaveAttribute('aria-current', 'page');

    // Endereço antigo com hash leva ao app atual enquanto a tela não é migrada (ao abrir e ao trocar o hash).
    await page.goto('/novo/referencia#journey');
    await expect(page).toHaveURL(/\/novo\/jornadas$/);
    // Módulo já migrado: o endereço antigo leva à tela nova.
    await page.goto('/novo/#people');
    await expect(page).toHaveURL(/\/novo\/comunidade$/);
    await page.goto('/novo/');
    await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
    await page.evaluate(() => (window.location.hash = 'campaigns'));
    await expect(page).toHaveURL(/\/novo\/campanhas$/);
  });

  test('navegação completa pelo teclado', async ({ page }) => {
    const errors = collectPageErrors(page);
    await openNewApp(page);

    // O primeiro Tab chega ao atalho para o conteúdo.
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Ir para o conteúdo' });
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main')).toBeFocused();

    // Ctrl+K abre a central de comandos; Enter executa o item filtrado.
    await page.keyboard.press('Control+k');
    const palette = page.getByRole('dialog', { name: 'Central de comandos' });
    await expect(palette).toBeVisible();
    await expectNoSeriousA11yViolations(page, 'central de comandos');
    await page.keyboard.type('referência');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/novo\/referencia$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Referência de componentes' })).toBeVisible();
    // Após trocar de página, o foco vai para o conteúdo.
    await expect(page.locator('#main')).toBeFocused();

    // "/" também abre; Esc fecha e devolve o foco.
    await page.keyboard.press('/');
    await expect(palette).toBeVisible();
    await page.keyboard.type('mariana');
    await expect(palette.getByRole('option', { name: /Mariana Costa/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(palette).toBeHidden();

    // "/" digitado num campo de texto não abre a central.
    await page.getByLabel('Nome completo').first().fill('a/b');
    await expect(palette).toBeHidden();

    // Voltar ao início pela marca institucional.
    await page.getByRole('link', { name: /UPE Conecta, ir para o início/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('painel de perfil', async ({ page }) => {
    await openNewApp(page);
    const trigger = page.getByRole('button', { name: 'Abrir meu perfil' });
    await trigger.click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByRole('heading', { name: 'Gestão de Relacionamento' })).toBeVisible();
    await expect(sheet).toContainText('Modo demonstração');
    await expect(sheet.getByRole('button', { name: 'Sair' })).toHaveCount(0);
    await expectNoSeriousA11yViolations(page, 'painel de perfil');
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test('página inexistente', async ({ page }) => {
    await openNewApp(page, '/novo/nao-existe');
    await expect(page.getByRole('heading', { level: 1, name: 'Página não encontrada' })).toBeVisible();
  });
});
