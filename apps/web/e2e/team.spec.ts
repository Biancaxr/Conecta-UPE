import { expect, test } from '@playwright/test';
import { collectPageErrors, expectNoHorizontalOverflow, expectNoSeriousA11yViolations, openNewApp, patchStore, readStore } from './helpers';

test('perfil pelo teclado, edição, iniciais e autoria do histórico (cenário de qa-profiles.mjs)', async ({ page }) => {
  const errors = collectPageErrors(page);
  await openNewApp(page);
  const avatar = page.getByRole('button', { name: 'Abrir meu perfil' });
  await avatar.focus();
  await page.keyboard.press('Enter');
  // Com o painel aberto, o resto da página fica oculto para leitores de tela; por isso o seletor CSS.
  await expect(page.locator('header button[aria-haspopup="dialog"][aria-expanded="true"]')).toHaveCount(1);
  await page.getByRole('link', { name: 'Editar meu perfil' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Meu perfil' })).toBeVisible();
  await expectNoSeriousA11yViolations(page, 'meu perfil');

  await page.getByLabel('Nome completo *').fill('Ana Martins');
  await page.getByLabel('E-mail').fill('ana.admin@example.com');
  await page.getByRole('button', { name: 'Salvar meu perfil' }).click();
  await expect(page.getByText('Seu perfil foi atualizado.')).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Nome completo *')).toHaveValue('Ana Martins');
  await expect(avatar).toContainText('AM');
  expect((await readStore(page)).audit[0].author).toBe('Ana Martins');
  expect(errors).toEqual([]);
});

test('equipe: cadastro, e-mail repetido, renomear e desativar (cenário de qa-profiles.mjs)', async ({ page }) => {
  const errors = collectPageErrors(page);
  await openNewApp(page, '/novo/equipe');
  await expect(page.getByRole('heading', { level: 1, name: 'Equipe e responsáveis' })).toBeVisible();
  await expectNoSeriousA11yViolations(page, 'equipe');

  await page.getByRole('button', { name: 'Cadastrar responsável' }).click();
  let dialog = page.getByRole('dialog', { name: 'Cadastrar responsável' });
  await expectNoSeriousA11yViolations(page, 'formulário de responsável');
  await dialog.getByLabel('Nome completo *').fill('Maria Oliveira');
  await dialog.getByLabel('E-mail *').fill('maria@example.com');
  await dialog.getByLabel('Setor *').fill('Escolaridade');
  await dialog.getByLabel('Cargo ou função').fill('Analista acadêmica');
  await dialog.getByRole('button', { name: 'Salvar responsável' }).click();
  await expect(page.getByText('Responsável salvo na equipe.')).toBeVisible();
  let store = await readStore(page);
  const maria = store.teamUsers.find((u: { email: string }) => u.email === 'maria@example.com');
  expect(maria.role).toBe('Responsável');

  await page.getByRole('button', { name: 'Cadastrar responsável' }).click();
  dialog = page.getByRole('dialog', { name: 'Cadastrar responsável' });
  await dialog.getByLabel('Nome completo *').fill('Duplicado');
  await dialog.getByLabel('E-mail *').fill('MARIA@example.com');
  await dialog.getByLabel('Setor *').fill('RH');
  await dialog.getByRole('button', { name: 'Salvar responsável' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Este e-mail já pertence a outro responsável.');
  expect((await readStore(page)).teamUsers).toHaveLength(2);
  await dialog.getByRole('button', { name: 'Cancelar' }).click();

  // Processo atribuído a Maria (criado como no app atual) acompanha a troca de nome.
  await patchStore(page, `s.tasks.unshift({ id: 'tm', title: 'Acompanhamento de matrícula', owner: 'Maria Oliveira', ownerId: '${maria.id}', personId: '', due: '', priority: 'Média', status: 'A fazer', description: '' });`);
  await page.getByRole('button', { name: 'Editar Maria Oliveira' }).click();
  dialog = page.getByRole('dialog', { name: 'Editar responsável' });
  await dialog.getByLabel('Nome completo *').fill('Maria Costa');
  await dialog.getByRole('button', { name: 'Salvar responsável' }).click();
  await expect(dialog).toBeHidden();
  store = await readStore(page);
  expect(store.tasks.find((t: { id: string }) => t.id === 'tm').owner).toBe('Maria Costa');

  // Desativar preserva o cadastro; o próprio administrador não tem o botão.
  await page.getByRole('button', { name: 'Desativar Maria Costa' }).click();
  await expect(page.getByText('Status do responsável atualizado.')).toBeVisible();
  await page.reload();
  expect((await readStore(page)).teamUsers.find((u: { id: string }) => u.id === maria.id).status).toBe('Inativo');
  await expect(page.getByRole('button', { name: 'Ativar Maria Costa' })).toBeVisible();
  const self = page.getByRole('row').filter({ hasText: 'Você' });
  await expect(self.getByRole('button', { name: /^Desativar/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('quem não é administrador não vê nem altera a equipe', async ({ page }) => {
  await openNewApp(page, '/novo/equipe');
  await patchStore(page, `s.teamUsers.find((u) => u.id === s.currentTeamUserId).role = 'Consulta';`);
  await expect(page.getByRole('heading', { level: 1, name: 'Gestão da equipe' })).toBeVisible();
  await expect(page.getByText('Área administrativa')).toBeVisible();
  await page.getByRole('button',{name:'Mais módulos'}).click();
  await expect(page.getByRole('menuitem',{name:'Equipe',exact:true})).toHaveCount(0);
});

for (const width of [375, 800, 1440]) {
  test(`perfil e equipe em ${width}px sem transbordar`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/novo/equipe', '/novo/perfil']) {
      await openNewApp(page, path);
      await expectNoHorizontalOverflow(page);
    }
    await page.getByRole('button', { name: 'Abrir meu perfil' }).click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();
    const box = (await sheet.boundingBox())!;
    expect(box.width).toBeLessThanOrEqual(width);
  });
}
