import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import {
  choose,
  collectPageErrors,
  expectNoHorizontalOverflow,
  expectNoSeriousA11yViolations,
  openNewApp,
  patchStore,
  readStore,
} from './helpers';

const rows = (page: import('@playwright/test').Page) => page.getByRole('region', { name: 'Pessoas' }).locator('tbody tr');

test('cadastro, persistência e histórico da jornada (cenário de qa.mjs)', async ({ page }) => {
  const errors = collectPageErrors(page);
  await openNewApp(page, '/novo/comunidade');

  await page.getByRole('button', { name: 'Cadastrar pessoa' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cadastrar pessoa' });
  await expectNoSeriousA11yViolations(page, 'formulário de pessoa');
  await dialog.getByLabel('Nome completo *').fill('Pessoa de Teste');
  await dialog.getByLabel('E-mail institucional').fill('teste@exemplo.com');
  await dialog.getByLabel('E-mail pessoal').fill('teste.pessoal@example.com');
  await dialog.getByLabel('Data de nascimento').fill('1999-03-14');
  await dialog.getByRole('button', { name: 'Salvar cadastro' }).click();
  await expect(page.getByText('Informações salvas. Histórico atualizado.')).toBeVisible();

  // O perfil da pessoa nova abre em seguida.
  const sheet = page.getByRole('dialog', { name: 'Pessoa de Teste' });
  await expect(sheet).toContainText('Cadastro de relacionamento criado');
  await expectNoSeriousA11yViolations(page, 'perfil da pessoa');
  await page.keyboard.press('Escape');

  await page.getByRole('searchbox', { name: 'Buscar pessoas' }).fill('Pessoa de Teste');
  await expect(rows(page)).toHaveCount(1);
  await rows(page).getByRole('button', { name: /^Pessoa de Teste/ }).click();
  await sheet.getByRole('button', { name: 'Editar cadastro' }).click();
  const edit = page.getByRole('dialog', { name: 'Editar cadastro' });
  await choose(page, 'Etapa da jornada', 'Egresso');
  await edit.getByRole('button', { name: 'Salvar cadastro' }).click();
  await expect(edit).toBeHidden();

  // Persistiu e o histórico registra a mudança de etapa.
  await page.reload();
  await expect(page.getByRole('dialog', { name: 'Pessoa de Teste' })).toContainText('Jornada atualizada: Pré-ingresso → Egresso');

  // O app atual enxerga o mesmo cadastro.
  const store = await readStore(page);
  const saved = store.people.find((p: { name: string }) => p.name === 'Pessoa de Teste');
  expect(saved.stage).toBe('Egresso');
  expect(store.audit[0].action).toBe('Cadastro atualizado');
  expect(store.audit[0].detail).toBe('Pessoa de Teste: Pré-ingresso → Egresso');
  await page.goto('/#people');
  await page.locator('#people-query').fill('Pessoa de Teste');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('validação do formulário e regras de e-mail', async ({ page }) => {
  await openNewApp(page, '/novo/comunidade');
  const count = (await readStore(page)).people.length;
  await page.getByRole('button', { name: 'Cadastrar pessoa' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cadastrar pessoa' });

  await dialog.getByRole('button', { name: 'Salvar cadastro' }).click();
  await expect(dialog.getByText('Informe o nome da pessoa.')).toBeVisible();
  await expect(dialog.getByText('Preencha pelo menos um e-mail de contato.')).toBeVisible();
  await expect(dialog.getByLabel('Nome completo *')).toHaveAttribute('aria-invalid', 'true');

  await dialog.getByLabel('Nome completo *').fill('Repetida');
  await dialog.getByLabel('E-mail institucional').fill('MARIANA.COSTA@exemplo.upe.br');
  await dialog.getByRole('button', { name: 'Salvar cadastro' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Este e-mail já pertence a outra pessoa cadastrada.');

  await dialog.getByLabel('E-mail institucional').fill('nova@exemplo.upe.br');
  await choose(page, 'Etapa da jornada', 'Egresso');
  await dialog.getByRole('button', { name: 'Salvar cadastro' }).click();
  await expect(dialog.getByText('Para um egresso, informe o e-mail pessoal para manter o vínculo.')).toBeVisible();

  await dialog.getByLabel('E-mail pessoal').fill('nao-e-email');
  await dialog.getByRole('button', { name: 'Salvar cadastro' }).click();
  await expect(dialog.getByText('Informe um e-mail válido.')).toBeVisible();

  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  expect((await readStore(page)).people.length).toBe(count);
});

test('busca, filtros no endereço, ordenação, paginação e exportação', async ({ page }) => {
  await openNewApp(page, '/novo/comunidade');
  await expect(page.getByText('16 pessoa(s) encontrada(s)', { exact: false })).toBeVisible();
  await expect(page.getByText('Página 1 de 2')).toBeVisible();
  await page.getByRole('button', { name: 'Próxima página' }).click();
  await expect(rows(page)).toHaveCount(6);

  // Busca sem acento encontra nome com acento.
  await page.getByRole('searchbox', { name: 'Buscar pessoas' }).fill('joao');
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('João Vitor Alves');
  await expect(page).toHaveURL(/q=joao/);

  await page.getByRole('searchbox', { name: 'Buscar pessoas' }).fill('');
  await choose(page, 'Filtrar tipo de vínculo', 'Docente');
  await expect(rows(page)).toHaveCount(3);
  for (const text of await rows(page).locator('td:nth-child(2)').allTextContents()) expect(text).toBe('Docente');

  // Ordenar por nome.
  await page.getByRole('button', { name: 'Pessoa', exact: true }).click();
  await expect(page.getByRole('columnheader', { name: 'Pessoa', exact: true })).toHaveAttribute('aria-sort', 'ascending');
  await expect(rows(page).first()).toContainText('Ana Beatriz Santos');

  // Exporta só o que está filtrado, no formato do app atual.
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar CSV' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('comunidade-upe.csv');
  const csv = fs.readFileSync((await file.path())!, 'utf8');
  expect(csv.startsWith('﻿"Nome";"Vínculo"')).toBe(true);
  expect(csv.trim().split('\r\n')).toHaveLength(4);

  // Filtro sem resultado e botão para limpar.
  await page.getByRole('searchbox', { name: 'Buscar pessoas' }).fill('ninguém com esse nome');
  await expect(page.getByRole('heading', { name: 'Nenhuma pessoa encontrada' })).toBeVisible();
  await page.getByRole('button', { name: 'Limpar filtros' }).click();
  await expect(page.getByText('16 pessoa(s) encontrada(s)', { exact: false })).toBeVisible();
});

test('conteúdo de usuário é exibido como texto (cenário de qa.mjs)', async ({ page }) => {
  await openNewApp(page, '/novo/comunidade');
  await patchStore(page, `s.people[0].name = '<img src=x onerror="window.injected=true">';`);
  await expect(page.getByRole('heading', { name: 'Gestão da comunidade' })).toBeVisible();
  await expect(rows(page).first()).toContainText('<img src=x');
  expect(await page.evaluate(() => (window as unknown as { injected?: boolean }).injected)).toBeUndefined();
  expect(await page.locator('main img[src="x"]').count()).toBe(0);
});

test('central de comandos abre o perfil e o cadastro', async ({ page }) => {
  await openNewApp(page);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('mariana');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/novo\/comunidade\?pessoa=p0$/);
  await expect(page.getByRole('dialog', { name: 'Mariana Costa' })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.keyboard.press('Control+k');
  await page.keyboard.type('cadastrar pessoa');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Cadastrar pessoa' })).toBeVisible();
});

for (const width of [375, 800, 1440]) {
  test(`Comunidade em ${width}px sem transbordar e sem violações`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openNewApp(page, '/novo/comunidade');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousA11yViolations(page, `comunidade em ${width}px`);
  });
}
