import { expect, test, type Page } from '@playwright/test';
import { collectPageErrors, expectNoSeriousA11yViolations, seedWithLegacyApp } from './helpers';

const user = { id: 'u1', name: 'Ana Beatriz Souza', email: 'ana@upe.br', department: 'Gestão de Pessoas', position: 'Coordenação', phone: null, role: 'admin' };

/** Simula a API do piloto. `me` muda conforme o login e o logout. */
async function mockApi(page: Page, options: { me?: number; login?: number } = {}) {
  let loggedIn = false;
  let meStatus = options.me ?? 401;
  const calls = { login: 0, logout: 0, body: null as unknown };
  await page.route('**/api/v1/auth/me', (route) =>
    loggedIn ? route.fulfill({ json: { user } }) : route.fulfill({ status: meStatus, json: { error: 'x' } }),
  );
  await page.route('**/api/v1/auth/login', async (route) => {
    calls.login++;
    calls.body = route.request().postDataJSON();
    const status = options.login ?? 200;
    if (status === 200) {
      loggedIn = true;
      return route.fulfill({ json: { user } });
    }
    return route.fulfill({ status, json: { error: 'x' } });
  });
  await page.route('**/api/v1/auth/logout', (route) => {
    calls.logout++;
    loggedIn = false;
    return route.fulfill({ status: 204 });
  });
  return { calls, setMe: (status: number) => (meStatus = status) };
}

test('login, sessão e logout com a API', async ({ page }) => {
  const errors = collectPageErrors(page);
  await seedWithLegacyApp(page);
  const api = await mockApi(page);
  await page.goto('/novo/entrar');

  await expect(page.getByRole('heading', { name: 'Acesse o Conecta' })).toBeVisible();
  await expect(page.getByLabel('E-mail institucional')).toBeFocused();
  await expectNoSeriousA11yViolations(page, 'tela de login');

  await page.getByLabel('E-mail institucional').fill('  ana@upe.br ');
  await page.getByLabel('Senha').fill('segredo');
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
  expect(api.calls.body).toEqual({ email: 'ana@upe.br', password: 'segredo' });
  await expect(page.getByText('Ambiente de demonstração')).toHaveCount(0);

  await page.getByRole('button', { name: 'Abrir meu perfil' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('heading', { name: user.name })).toBeVisible();
  await expect(sheet).toContainText('Administrador');
  await expect(sheet).toContainText('Gestão de Pessoas');
  await sheet.getByRole('button', { name: 'Sair' }).click();

  await expect(page.getByRole('heading', { name: 'Acesse o Conecta' })).toBeVisible();
  expect(api.calls.logout).toBe(1);
  expect(errors).toEqual([]);
});

for (const [status, message] of [
  [401, 'E-mail ou senha inválidos.'],
  [429, 'Muitas tentativas. Aguarde 15 minutos e tente novamente.'],
] as const) {
  test(`login recusado com ${status}`, async ({ page }) => {
    await seedWithLegacyApp(page);
    await mockApi(page, { login: status });
    await page.goto('/novo/entrar');
    await page.getByLabel('E-mail institucional').fill('ana@upe.br');
    await page.getByLabel('Senha').fill('errada');
    await page.getByRole('button', { name: 'Entrar no ambiente' }).click();
    await expect(page.getByRole('alert')).toHaveText(message);
    await expect(page.getByRole('button', { name: 'Entrar no ambiente' })).toBeEnabled();
  });
}

test('formulário exige e-mail e senha antes de chamar a API', async ({ page }) => {
  await seedWithLegacyApp(page);
  const api = await mockApi(page);
  await page.goto('/novo/entrar');
  await page.getByRole('button', { name: 'Entrar no ambiente' }).click();
  await expect(page.getByLabel('E-mail institucional')).toBeFocused();
  expect(api.calls.login).toBe(0);
});

test('API indisponível mostra aviso e permite tentar de novo', async ({ page }) => {
  await seedWithLegacyApp(page);
  const api = await mockApi(page, { me: 502 });
  await page.goto('/novo/entrar');
  await expect(page.getByRole('heading', { name: 'Ambiente indisponível' })).toBeVisible();
  await expectNoSeriousA11yViolations(page, 'ambiente indisponível');

  api.setMe(404);
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
  await expect(page.getByText('Ambiente de demonstração')).toBeVisible();
});
