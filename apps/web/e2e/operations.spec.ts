import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import { dayOffset } from '../src/domain/dates';
import { choose, collectPageErrors, expectNoHorizontalOverflow, expectNoSeriousA11yViolations, openNewApp, readStore } from './helpers';

test('processos: criar, mudar etapa com histórico e vincular pessoa (cenário de qa.mjs)', async ({ page }) => {
  const errors = collectPageErrors(page);
  await openNewApp(page, '/novo/processos');
  await expectNoSeriousA11yViolations(page, 'processos');

  await page.getByRole('button', { name: 'Novo processo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Criar processo' });
  await expectNoSeriousA11yViolations(page, 'formulário de processo');
  await dialog.getByRole('button', { name: 'Salvar processo' }).click();
  await expect(dialog.getByText('Informe o título do processo.')).toBeVisible();
  await dialog.getByLabel('Título *').fill('Acompanhamento de matrícula');
  await choose(page, 'Prioridade', 'Alta');
  await choose(page, 'Pessoa relacionada', 'Lucas Almeida');
  await dialog.getByRole('button', { name: 'Salvar processo' }).click();
  await expect(dialog).toBeHidden();

  const card = page.getByRole('article').filter({ hasText: 'Acompanhamento de matrícula' });
  await expect(card).toContainText('Alta prioridade');
  await expect(card).toContainText('Lucas Almeida');
  await page.getByRole('combobox', { name: 'Etapa de Acompanhamento de matrícula' }).click();
  await page.getByRole('option', { name: 'Em andamento' }).click();
  await expect(page.getByText('Etapa atualizada e registrada no histórico.')).toBeVisible();
  const store = await readStore(page);
  expect(store.audit[0].detail).toBe('Acompanhamento de matrícula: A fazer → Em andamento');
  expect(store.tasks[0].personId).toBe('p1');
  expect(errors).toEqual([]);
});

test('perfil da pessoa cria processo já vinculado', async ({ page }) => {
  await openNewApp(page, '/novo/comunidade');
  await page.goto('/novo/comunidade?pessoa=p3');
  await page.getByRole('dialog', { name: 'Rafael Oliveira' }).getByRole('link', { name: 'Criar processo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Criar processo' });
  await expect(dialog.getByLabel('Pessoa relacionada')).toHaveText('Rafael Oliveira');
});

test('atendimento: dúvida só é resolvida com resposta (cenário de qa.mjs)', async ({ page }) => {
  await openNewApp(page, '/novo/atendimento');
  await page.getByRole('searchbox', { name: 'Pesquisar orientações' }).fill('matricula');
  await expect(page.getByText('Onde encontro orientações para matrícula?')).toBeVisible();
  await expect(page.getByText('Como atualizar meus dados de contato?')).toBeHidden();

  await page.getByRole('button', { name: 'Registrar dúvida' }).click();
  const create = page.getByRole('dialog', { name: 'Registrar uma dúvida' });
  await create.getByLabel('Assunto *').fill('Como emitir declaração?');
  await create.getByLabel('Nome de quem solicita *').fill('Ana Souza');
  await create.getByRole('button', { name: 'Registrar dúvida' }).click();
  await expect(create).toBeHidden();

  await page.getByRole('button', { name: 'Acompanhar: Como emitir declaração?' }).click();
  const detail = page.getByRole('dialog', { name: 'Acompanhar atendimento' });
  await expectNoSeriousA11yViolations(page, 'atendimento');
  await choose(page, 'Situação', 'Resolvido');
  await detail.getByRole('button', { name: 'Atualizar atendimento' }).click();
  await expect(detail.getByRole('alert')).toHaveText('Registre uma orientação antes de concluir o atendimento.');
  await detail.getByLabel('Orientação / resposta').fill('Solicite na secretaria do campus.');
  await detail.getByRole('button', { name: 'Atualizar atendimento' }).click();
  await expect(detail).toBeHidden();
  await expect(page.getByRole('listitem').filter({ hasText: 'Como emitir declaração?' })).toContainText('Resolvido');
});

test('canal UPE: comunicado salvo e filtrado por público (cenário de qa.mjs)', async ({ page }) => {
  await openNewApp(page, '/novo/canal');
  await page.getByRole('button', { name: 'Novo comunicado' }).click();
  const dialog = page.getByRole('dialog', { name: 'Criar comunicado' });
  await dialog.getByLabel('Título *').fill('Semana acadêmica');
  await choose(page, 'Público', 'Docente');
  await dialog.getByLabel('Conteúdo *').fill('Programação completa no site.');
  await dialog.getByRole('button', { name: 'Salvar no mural' }).click();
  await expect(page.getByRole('heading', { name: 'Semana acadêmica' })).toBeVisible();

  await choose(page, 'Filtrar comunicados por público', 'Discente');
  await expect(page.getByRole('heading', { name: 'Semana acadêmica' })).toBeHidden();
  // Comunicados para toda a comunidade aparecem em qualquer filtro.
  await expect(page.getByRole('heading', { name: 'Mantenha seus contatos atualizados' })).toBeVisible();

  // A central de comandos encontra pessoas e módulos (busca global).
  await page.keyboard.press('Control+k');
  await page.keyboard.type('canal');
  await expect(page.getByRole('option', { name: /Canal UPE/ })).toBeVisible();
});

test('calendário: evento com validação de horário, edição, exclusão com confirmação e .ics (cenários de qa-calendar.mjs)', async ({ page }) => {
  const errors = collectPageErrors(page);
  const date = dayOffset(2);
  await openNewApp(page, `/novo/calendario?mes=${date.slice(0, 7)}&dia=${date}`);
  await expectNoSeriousA11yViolations(page, 'calendário');

  // Prazos de processos e aniversários entram sozinhos (dados lidos dos registros).
  const month = await readStore(page);
  const taskInMonth = month.tasks.find((t: { due: string; status: string }) => t.due.slice(0, 7) === date.slice(0, 7) && t.status !== 'Concluído');
  if (taskInMonth) await expect(page.getByRole('button', { name: `${taskInMonth.title} (Processos)` }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Novo evento' }).click();
  const form = page.getByRole('dialog', { name: 'Cadastrar evento' });
  await form.getByLabel('Título *').fill('Reunião, com vírgula; e ponto');
  await form.getByLabel('Horário de início').fill('14:00');
  await form.getByLabel('Horário de término').fill('13:00');
  await form.getByRole('button', { name: 'Salvar evento' }).click();
  await expect(form.getByRole('alert')).toHaveText('O término deve ser posterior ao início no mesmo dia.');
  await form.getByLabel('Horário de término').fill('15:30');
  await form.getByLabel('Local ou link da reunião').fill('Sala 2');
  await form.getByRole('button', { name: 'Salvar evento' }).click();
  await expect(page.getByText('Evento salvo no calendário.')).toBeVisible();

  // Filtro por categoria.
  await choose(page, 'Filtrar categoria', 'Eventos');
  const eventButton = page.getByRole('button', { name: /Reunião, com vírgula; e ponto \(Eventos\)/ }).first();
  await expect(eventButton).toBeVisible();
  if (taskInMonth) await expect(page.getByRole('button', { name: `${taskInMonth.title} (Processos)` })).toHaveCount(0);

  // .ics com campos escapados.
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar .ics' }).click();
  const ics = fs.readFileSync((await (await download).path())!, 'utf8');
  expect(ics).toContain('SUMMARY:Reunião\\, com vírgula\\; e ponto');
  expect(ics).toContain(`DTSTART:${date.replaceAll('-', '')}T140000`);

  // Editar e excluir (cancelar preserva).
  await eventButton.click();
  const detail = page.getByRole('dialog', { name: 'Reunião, com vírgula; e ponto' });
  await detail.getByRole('button', { name: 'Editar evento' }).click();
  const edit = page.getByRole('dialog', { name: 'Editar evento' });
  await edit.getByLabel('Título *').fill('Reunião remarcada');
  await edit.getByRole('button', { name: 'Salvar evento' }).click();
  await expect(edit).toBeHidden();
  await page.reload();
  await choose(page, 'Filtrar categoria', 'Eventos');
  await page.getByRole('button', { name: /Reunião remarcada \(Eventos\)/ }).first().click();
  await page.getByRole('button', { name: 'Excluir evento' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar' }).click();
  expect((await readStore(page)).calendarEvents.some((e: { title: string }) => e.title === 'Reunião remarcada')).toBe(true);
  await page.getByRole('button', { name: 'Excluir evento' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirmar exclusão' }).click();
  await expect(page.getByText('Evento excluído da agenda.')).toBeVisible();
  expect((await readStore(page)).calendarEvents.some((e: { title: string }) => e.title === 'Reunião remarcada')).toBe(false);
  expect(errors).toEqual([]);
});

test('calendário: navegação entre meses e anos e aniversários recorrentes', async ({ page }) => {
  await openNewApp(page, '/novo/calendario?mes=2027-01');
  await expect(page.getByRole('heading', { name: 'Janeiro de 2027' })).toBeVisible();
  await page.getByRole('button', { name: 'Mês anterior' }).click();
  await expect(page.getByRole('heading', { name: 'Dezembro de 2026' })).toBeVisible();
  await page.getByRole('button', { name: 'Próximo mês' }).click();
  await page.getByRole('button', { name: 'Próximo mês' }).click();
  await expect(page.getByRole('heading', { name: 'Fevereiro de 2027' })).toBeVisible();
  // Mariana (p0) nasceu em 15/01: o aniversário aparece todo ano.
  await page.goto('/novo/calendario?mes=2028-01&dia=2028-01-15');
  await expect(page.getByRole('button', { name: 'Aniversário · Mariana Costa (Aniversários)' }).first()).toBeVisible();
});

for (const width of [375, 800, 1440]) {
  test(`processos, atendimento, canal e calendário em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/novo/processos', '/novo/atendimento', '/novo/canal', '/novo/calendario']) {
      await openNewApp(page, path);
      await expectNoHorizontalOverflow(page);
    }
    await expectNoSeriousA11yViolations(page, `calendário em ${width}px`);
  });
}
