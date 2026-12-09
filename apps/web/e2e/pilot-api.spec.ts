/**
 * Cenário do piloto contra o stack real (nginx + API + PostgreSQL), com login de verdade.
 * Roda só com E2E_STACK_URL definido (scripts/run-stack-e2e.mjs sobe um stack descartável).
 */
import { expect, test, type Page } from "@playwright/test";
import { choose, expectNoSeriousA11yViolations } from "./helpers";
import { expectNoHorizontalOverflow } from "./helpers";

const stack = process.env.E2E_STACK_URL;
const admin = {
  email: process.env.E2E_ADMIN_EMAIL ?? "admin@e2e.test",
  password: process.env.E2E_ADMIN_PASSWORD ?? "",
};

test.skip(!stack, "Defina E2E_STACK_URL para rodar contra o stack com a API.");
test.use({ baseURL: stack });
test.describe.configure({ mode: "serial" });

async function login(page: Page, email: string, password: string) {
  await page.bringToFront();
  await page.goto("/novo/entrar");
  await page.getByLabel("E-mail institucional").fill(email);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Entrar no ambiente" }).click();
  // Espera a resposta do login antes de navegar (senão a navegação cancela o pedido).
  await expect(
    page.getByRole("heading", { name: "Acesse o Conecta" }),
  ).toBeHidden();
}

async function logout(page: Page) {
  await page.getByRole("button", { name: "Abrir meu perfil" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sair" }).click();
  await expect(
    page.getByRole("heading", { name: "Acesse o Conecta" }),
  ).toBeVisible();
}

let temporaryPassword = "";

test("pessoas no banco: cadastro, etapa com histórico, importação e arquivamento", async ({
  page,
}) => {
  await login(page, admin.email, admin.password);
  await expect(
    page.getByRole("heading", { level: 1, name: "Início" }),
  ).toBeVisible();
  await page.goto("/novo/comunidade");
  await expect(
    page.getByRole("heading", { name: "Nenhuma pessoa cadastrada" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Cadastrar pessoa" }).click();
  const dialog = page.getByRole("dialog", { name: "Cadastrar pessoa" });
  await dialog.getByLabel("Nome completo *").fill("Pessoa do Piloto");
  await expect(dialog.getByLabel("Curso ou setor")).toHaveValue("");
  await dialog.getByLabel("Curso ou setor").fill("Sistemas de Informação");
  await dialog.getByLabel("E-mail institucional").fill("piloto@upe.br");
  await dialog.getByRole("button", { name: "Salvar cadastro" }).click();
  const sheet = page.getByRole("dialog", { name: "Pessoa do Piloto" });
  await expect(sheet).toContainText("Cadastro de relacionamento criado");

  await sheet.getByRole("button", { name: "Editar cadastro" }).click();
  await choose(page, "Etapa da jornada", "Egresso");
  const edit = page.getByRole("dialog", { name: "Editar cadastro" });
  await edit.getByRole("button", { name: "Salvar cadastro" }).click();
  // A regra do egresso também vale na API.
  await expect(
    edit.getByText(
      "Para um egresso, informe o e-mail pessoal para manter o vínculo.",
    ),
  ).toBeVisible();
  await edit.getByLabel("E-mail pessoal").fill("piloto@example.com");
  await edit.getByRole("button", { name: "Salvar cadastro" }).click();
  await expect(edit).toBeHidden();
  await expect(sheet).toContainText(
    "Jornada atualizada: Pré-ingresso → Egresso",
  );
  await expect(sheet).toContainText("Administrador do E2E");
  await page.keyboard.press("Escape");

  // E-mail repetido barrado pelo banco, com a mensagem do app.
  await page.getByRole("button", { name: "Cadastrar pessoa" }).click();
  const dup = page.getByRole("dialog", { name: "Cadastrar pessoa" });
  await dup.getByLabel("Nome completo *").fill("Outra");
  await dup.getByLabel("Curso ou setor").fill("Sistemas de Informação");
  await dup.getByLabel("E-mail institucional").fill("PILOTO@upe.br");
  await dup.getByRole("button", { name: "Salvar cadastro" }).click();
  await expect(dup.getByRole("alert")).toHaveText(
    "Este e-mail já pertence a outra pessoa cadastrada.",
  );
  await dup.getByRole("button", { name: "Cancelar" }).click();

  // Importação: valida antes, grava só as válidas.
  const csv =
    '"Nome";"Vínculo";"Etapa";"Curso / setor";"Período";"E-mail institucional";"E-mail pessoal";"Telefone";"Nascimento";"Ingresso";"Situação profissional";"Receber comunicações"\r\n' +
    '"João Importado";"Discente";"Vínculo ativo";"Pedagogia";"2";"joao@upe.br";"";"";"";"";"";"Sim"\r\n' +
    '"Sem Email";"Discente";"Vínculo ativo";"Pedagogia";"";"";"";"";"";"";"";"Sim"\r\n';
  await page.getByRole("button", { name: "Importar CSV" }).click();
  const importDialog = page.getByRole("dialog", { name: "Importar pessoas" });
  await importDialog
    .getByLabel("Arquivo CSV")
    .setInputFiles({
      name: "pessoas.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csv),
    });
  await expect(importDialog).toContainText(
    "1 de 2 linha(s) prontas para importar",
  );
  await expect(importDialog).toContainText(
    "Linha 3 (Sem Email): Preencha pelo menos um e-mail de contato.",
  );
  await importDialog
    .getByRole("button", { name: "Importar 1 pessoa(s)" })
    .click();
  await expect(
    page.getByText("2 pessoa(s) encontrada(s)", { exact: false }),
  ).toBeVisible();

  // Busca no servidor sem acentos.
  await page.getByRole("searchbox", { name: "Buscar pessoas" }).fill("joao");
  await expect(
    page.getByRole("region", { name: "Pessoas" }).locator("tbody tr"),
  ).toHaveCount(1);
  await expectNoSeriousA11yViolations(page, "comunidade com API");

  // Arquivar.
  await page
    .getByRole("region", { name: "Pessoas" })
    .getByRole("button", { name: /^João Importado/ })
    .click();
  await page
    .getByRole("dialog", { name: "João Importado" })
    .getByRole("button", { name: "Arquivar" })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Arquivar" })
    .click();
  await expect(page.getByText("Cadastro arquivado.")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Nenhuma pessoa encontrada" }),
  ).toBeVisible();
});

test("equipe: senha temporária, troca obrigatória e permissão por papel", async ({
  page,
}) => {
  await login(page, admin.email, admin.password);
  await page.goto("/novo/equipe");
  await page.getByRole("button", { name: "Cadastrar responsável" }).click();
  const dialog = page.getByRole("dialog", { name: "Cadastrar responsável" });
  await dialog.getByLabel("Nome completo *").fill("Maria do Piloto");
  await dialog.getByLabel("E-mail *").fill("maria@upe.br");
  await dialog.getByLabel("Setor *").fill("Escolaridade");
  await dialog.getByRole("button", { name: "Gerar senha" }).click();
  temporaryPassword = await dialog
    .getByLabel("Senha temporária (opcional)")
    .inputValue();
  expect(temporaryPassword).toHaveLength(14);
  await dialog.getByRole("button", { name: "Salvar responsável" }).click();
  const row = page.getByRole("row").filter({ hasText: "maria@upe.br" });
  await expect(row).toContainText("Troca de senha pendente");
  await logout(page);

  // Primeiro acesso: obrigada a trocar a senha.
  await login(page, "maria@upe.br", temporaryPassword);
  await expect(
    page.getByRole("heading", { name: "Crie uma nova senha" }),
  ).toBeVisible();
  await page.getByLabel("Senha atual").fill(temporaryPassword);
  await page
    .getByLabel("Nova senha (mínimo de 12 caracteres)")
    .fill("senha-da-maria-2026");
  await page.getByLabel("Confirme a nova senha").fill("senha-da-maria-2026");
  await page.getByRole("button", { name: "Salvar e continuar" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Início" }),
  ).toBeVisible();

  // Responsável: edita pessoas, mas não vê a equipe.
  await page.getByRole("button", { name: "Mais módulos" }).click();
  await expect(
    page.getByRole("menuitem", { name: "Equipe", exact: true }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.goto("/novo/equipe");
  await expect(page.getByText("Área administrativa")).toBeVisible();
  await logout(page);
  await login(page, "maria@upe.br", "senha-da-maria-2026");
  await expect(
    page.getByRole("heading", { level: 1, name: "Início" }),
  ).toBeVisible();
});

test("operação acadêmica no banco: processo, calendário, atendimento e comunicado", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await login(page, admin.email, admin.password);
  await expect(
    page.getByRole("heading", { level: 1, name: "Início" }),
  ).toBeVisible();

  // Processo atribuído a uma pessoa da equipe e vinculado a uma pessoa da Comunidade.
  await page.goto("/novo/processos");
  await expect(page.getByText("0 processos em aberto")).toBeVisible();
  await page.getByRole("button", { name: "Novo processo" }).click();
  const form = page.getByRole("dialog", { name: "Criar processo" });
  await form.getByLabel("Título *").fill("Validar documentos do piloto");
  await choose(page, "Responsável", "Maria do Piloto");
  await choose(page, "Pessoa relacionada", "Pessoa do Piloto");
  await form.getByRole("button", { name: "Salvar processo" }).click();
  await expect(form).toBeHidden();
  const card = page
    .getByRole("article")
    .filter({ hasText: "Validar documentos do piloto" });
  await expect(card).toContainText("Maria do Piloto");
  await page
    .getByRole("combobox", { name: "Etapa de Validar documentos do piloto" })
    .click();
  await page.getByRole("option", { name: "Em andamento" }).click();
  await expect(
    page.getByText("Etapa atualizada e registrada no histórico."),
  ).toBeVisible();

  // Calendário: o prazo aparece sozinho; evento novo vai para o banco.
  await page.goto("/novo/calendario");
  await choose(page, "Filtrar categoria", "Processos");
  await expect(
    page
      .getByRole("button", {
        name: /Validar documentos do piloto \(Processos\)/,
      })
      .first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Novo evento" }).click();
  const event = page.getByRole("dialog", { name: "Cadastrar evento" });
  await event.getByLabel("Título *").fill("Reunião do piloto");
  await event.getByLabel("Horário de início").fill("10:00");
  await event.getByRole("button", { name: "Salvar evento" }).click();
  await expect(page.getByText("Evento salvo no calendário.")).toBeVisible();
  await choose(page, "Filtrar categoria", "Eventos");
  await expect(
    page.getByRole("button", { name: /Reunião do piloto \(Eventos\)/ }).first(),
  ).toBeVisible();

  // Atendimento: só conclui com resposta.
  await page.goto("/novo/atendimento");
  await page.getByRole("button", { name: "Registrar dúvida" }).click();
  const ticket = page.getByRole("dialog", { name: "Registrar uma dúvida" });
  await ticket.getByLabel("Assunto *").fill("Declaração de vínculo");
  await ticket.getByLabel("Nome de quem solicita *").fill("Pessoa do Piloto");
  await ticket.getByRole("button", { name: "Registrar dúvida" }).click();
  await page
    .getByRole("button", { name: "Acompanhar: Declaração de vínculo" })
    .click();
  const detail = page.getByRole("dialog", { name: "Acompanhar atendimento" });
  await choose(page, "Situação", "Resolvido");
  await detail.getByRole("button", { name: "Atualizar atendimento" }).click();
  await expect(detail.getByRole("alert")).toHaveText(
    "Registre uma orientação antes de concluir o atendimento.",
  );
  await detail
    .getByLabel("Orientação / resposta")
    .fill("Emitida pela secretaria.");
  await detail.getByRole("button", { name: "Atualizar atendimento" }).click();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Declaração de vínculo" }),
  ).toContainText("Resolvido");

  // Comunicado: rascunho e publicação pelo administrador.
  await page.goto("/novo/canal");
  await page.getByRole("button", { name: "Novo comunicado" }).click();
  const notice = page.getByRole("dialog", { name: "Criar comunicado" });
  await notice.getByLabel("Título *").fill("Início do piloto");
  await notice.getByLabel("Conteúdo *").fill("O Conecta entra em operação.");
  await notice.getByRole("button", { name: "Salvar rascunho" }).click();
  const article = page
    .getByRole("article")
    .filter({ hasText: "Início do piloto" });
  await expect(article).toContainText("Rascunho");
  await article
    .getByRole("button", { name: "Publicar Início do piloto" })
    .click();
  await expect(article).toContainText("Publicado");
  await expectNoSeriousA11yViolations(page, "canal com API");
  expect(errors).toEqual([]);
});

test("React na raiz e campanhas: prévia, aprovação, calendário, cancelamento e caixa de saída", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await login(page, admin.email, admin.password);
  await expect(
    page.getByRole("heading", { level: 1, name: "Início" }),
  ).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");
  await page.getByRole("link", { name: "Campanhas", exact: true }).click();
  await expect(page).toHaveURL(/\/campanhas$/);
  await page
    .getByRole("button", { name: "Criar campanha", exact: true })
    .click();
  const form = page.getByRole("dialog", { name: "Criar campanha" });
  await form.getByLabel("Nome da campanha").fill("Campanha do piloto");
  await choose(page, "Modelo de mensagem", "Aniversários da comunidade");
  await form
    .getByLabel("Assunto", { exact: true })
    .fill("Olá, {{primeiro_nome}}");
  await form
    .getByLabel("Mensagem", { exact: true })
    .fill("{{primeiro_nome}}, esta é uma mensagem do piloto.");
  await form.getByRole("button", { name: "Conferir destinatários" }).click();
  await expect(form.getByRole("status")).toContainText(
    "1 destinatário(s) elegível(is)",
  );
  await expect(form.getByRole("status")).toContainText("Olá, Pessoa");
  await expectNoSeriousA11yViolations(page, "formulário de campanha");
  await form.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(form).toBeHidden();
  const card = page
    .getByRole("listitem")
    .filter({
      has: page.getByRole("heading", {
        name: "Campanha do piloto",
        exact: true,
      }),
    });
  await card.getByRole("button", { name: "Ver campanha" }).click();
  const detail = page.getByRole("dialog", {
    name: "Campanha do piloto",
    exact: true,
  });
  const planned = new Date(Date.now() + 120_000);
  const local = new Date(
    planned.getTime() - planned.getTimezoneOffset() * 60_000,
  )
    .toISOString()
    .slice(0, 16);
  await detail.getByLabel("Data e horário da execução").fill(local);
  await detail.getByRole("button", { name: "Aprovar e programar" }).click();
  await expect(detail).toBeHidden();
  await expect(card).toContainText("Programada");
  await page.goto("/calendario");
  await choose(page, "Filtrar categoria", "Campanhas");
  await expect(
    page
      .getByRole("button", { name: /Campanha do piloto \(Campanhas\)/ })
      .first(),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /Campanha do piloto \(Campanhas\)/ })
    .first()
    .click();
  await expect(
    page.getByRole("dialog", { name: "Campanha do piloto" }),
  ).toBeVisible();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Fechar", exact: true })
    .click();
  await page
    .getByRole("listitem")
    .filter({
      has: page.getByRole("heading", {
        name: "Campanha do piloto",
        exact: true,
      }),
    })
    .getByRole("button", { name: "Cancelar campanha" })
    .click();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Campanha do piloto" }),
  ).toContainText("Cancelada");

  // O agendamento de poucos segundos permite acompanhar o worker real sem esperar um minuto.
  const response = await page.request.post("/api/v1/campaigns", {
    data: {
      title: "Saída do piloto",
      subject: "Olá, {{primeiro_nome}}",
      body: "Mensagem para {{primeiro_nome}}",
      channel: "E-mail",
      scope: "Todos",
      stage: "Todas",
      course: "Todos",
      period: "",
    },
  });
  expect(response.status()).toBe(201);
  const campaign = await response.json();
  const scheduled = await page.request.post(
    `/api/v1/campaigns/${campaign.id}/schedule`,
    { data: { scheduledAt: new Date(Date.now() + 1500).toISOString() } },
  );
  expect(scheduled.status()).toBe(200);
  const output = page
    .getByRole("listitem")
    .filter({
      has: page.getByRole("heading", { name: "Saída do piloto", exact: true }),
    });
  await expect(output).toContainText("Concluída", { timeout: 20_000 });
  await output.getByRole("button", { name: "Ver campanha" }).click();
  const outbox = page.getByRole("dialog", {
    name: "Saída do piloto",
    exact: true,
  });
  await expect(outbox).toContainText("Gerada");
  await outbox.locator("summary").click();
  await expect(
    outbox.getByText("Mensagem para Pessoa", { exact: true }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page, "caixa de saída");
  await outbox.getByRole("button", { name: "Fechar", exact: true }).click();
  for (const width of [375, 800, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoHorizontalOverflow(page);
  }
});

test("Radar → ficha → interação → passagem entre unidades com prazo e responsável", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await login(page, admin.email, admin.password);
  await expect(
    page.getByRole("heading", { level: 1, name: "Início" }),
  ).toBeVisible();
  const me = (await (await page.request.get("/api/v1/auth/me")).json()).user;
  const create = async (url: string, data: unknown) => {
    const r = await page.request.post("/api" + url, { data });
    expect(r.status(), await r.text()).toBe(201);
    return r.json();
  };
  const person = await create("/v1/people", {
    name: "Ana Fluxo Radar",
    type: "Discente",
    stage: "Vínculo ativo",
    course: "Curso do fluxo institucional",
    period: "3",
    email: "ana.radar@e2e.test",
    personal: "ana.radar.pessoal@e2e.test",
    consent: true,
  });
  const target = await create("/v1/institution/units", {
    name: "Setor de retorno do E2E",
  });
  const due = new Date();
  due.setDate(due.getDate() + 3);
  const dueOn = due.toISOString().slice(0, 10);
  const task = await create("/v1/tasks", {
    title: "Conferir documentos do grupo Radar",
    owner: me.name,
    ownerId: me.id,
    due: dueOn,
    priority: "Alta",
    status: "A fazer",
    personId: person.id,
  });
  const campaign = await create("/v1/campaigns", {
    title: "Lembrete do grupo Radar",
    subject: "Documentos",
    body: "Olá, {{primeiro_nome}}",
    channel: "E-mail",
  });
  const segment = await create("/v1/institution/segments", {
    name: "Grupo de acompanhamento Radar",
    criteria: {
      courses: ["Curso do fluxo institucional"],
      minPeriod: 3,
      maxPeriod: 3,
    },
  });
  await page.goto("/radar");
  await page
    .getByRole("button", { name: "Conectar prazo", exact: true })
    .first()
    .click();
  const deadline = page.getByRole("dialog", {
    name: "Conectar prazo ao semestre",
  });
  await deadline
    .getByLabel("Título do prazo")
    .fill("Matrícula do grupo acompanhado");
  await deadline.getByLabel("Data limite").fill(dueOn);
  await choose(page, "Responsável", me.name);
  await choose(page, "Segmento dinâmico", segment.name);
  await deadline
    .getByLabel("O que precisa acontecer")
    .fill("Conferir a documentação e acompanhar o retorno com a equipe.");
  await deadline
    .getByRole("checkbox", { name: task.title, exact: true })
    .check();
  await deadline
    .getByRole("checkbox", { name: campaign.title, exact: true })
    .check();
  await deadline
    .getByRole("button", { name: "Salvar prazo", exact: true })
    .click();
  await expect(deadline).toBeHidden();
  await page
    .getByRole("button", {
      name: "Matrícula do grupo acompanhado",
      exact: true,
    })
    .click();
  const context = page.getByRole("dialog", {
    name: "Matrícula do grupo acompanhado",
    exact: true,
  });
  await expect(context).toContainText("O que falta fazer · 1");
  await expect(
    context.getByRole("link", { name: campaign.title + " · Campanha" }),
  ).toBeVisible();
  await context.getByRole("link", { name: person.name, exact: true }).click();
  const profile = page.getByRole("dialog", { name: person.name, exact: true });
  await profile
    .getByRole("button", { name: "Registrar interação", exact: true })
    .click();
  const interaction = page.getByRole("dialog", {
    name: "Registrar interação",
    exact: true,
  });
  await interaction
    .getByLabel("Descrição da interação")
    .fill("Conferência realizada; aguarda validação do setor de destino.");
  await interaction.getByRole("button", { name: "Salvar registro" }).click();
  await expect(interaction).toBeHidden();
  await expect(profile).toContainText(
    "Conferência realizada; aguarda validação do setor de destino.",
  );
  await profile
    .getByRole("button", { name: "Encaminhar", exact: true })
    .click();
  const handoff = page.getByRole("dialog", {
    name: "Encaminhar acompanhamento",
  });
  await choose(page, "Unidade de destino", target.name);
  await choose(
    page,
    "Responsável pelo retorno",
    `${me.name} · ${me.department}`,
  );
  await handoff.getByLabel("Prazo do retorno").fill(dueOn);
  await handoff
    .getByLabel("Motivo do encaminhamento")
    .fill("Validar a documentação e retornar à equipe de origem.");
  await handoff
    .getByRole("checkbox", { name: /Conferência realizada/ })
    .check();
  await handoff.getByRole("button", { name: "Salvar registro" }).click();
  await expect(handoff).toBeHidden();
  await expect(profile).toContainText("Aguarda retorno");
  await expect(profile).toContainText(target.name);
  await expectNoSeriousA11yViolations(
    page,
    "ficha com passagem entre unidades",
  );
  const workspace = await (
    await page.request.get(`/api/v1/people/${person.id}/workspace`)
  ).json();
  expect(workspace.handoffs[0].target_unit_id).toBe(target.id);
  expect(workspace.handoffs[0].owner_id).toBe(me.id);
  expect(workspace.interactions).toHaveLength(1);
  await page.keyboard.press("Escape");
  await page.goto("/comunidade?q=Ana&tipo=Discente");
  await page
    .getByRole("region", { name: "Pessoas" })
    .getByRole("button", { name: new RegExp('^'+person.name) })
    .click();
  await expect(page.getByRole("dialog", { name: person.name })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("searchbox", { name: "Buscar pessoas" }),
  ).toHaveValue("Ana");
  await expect(page).toHaveURL(/q=Ana&tipo=Discente$/);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Calendário de trabalho" }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/institucional-desktop.png",
    fullPage: true,
  });
});

test("oportunidade → critérios explicáveis → revisão humana → rascunho existente de campanha", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await login(page, admin.email, admin.password);
  await expect(
    page.getByRole("heading", { level: 1, name: "Início" }),
  ).toBeVisible();
  const r = await page.request.post("/api/v1/people", {
    data: {
      name: "Bruno precisa de conferência",
      type: "Discente",
      stage: "Vínculo ativo",
      course: "Curso do fluxo institucional",
      email: "bruno.conferencia@e2e.test",
      consent: true,
    },
  });
  expect(r.status()).toBe(201);
  await page.goto("/oportunidades");
  await page
    .getByRole("button", { name: "Cadastrar oportunidade", exact: true })
    .click();
  const form = page.getByRole("dialog", { name: "Cadastrar oportunidade" });
  await form
    .getByLabel("Nome da oportunidade")
    .fill("Monitoria com critérios conferidos");
  await choose(page, "Tipo de oportunidade", "Monitoria");
  const due = new Date();
  due.setDate(due.getDate() + 10);
  await form
    .getByLabel("Prazo da oportunidade")
    .fill(due.toISOString().slice(0, 10));
  await form
    .getByLabel("Orientações e descrição")
    .fill("Acompanhamento acadêmico com revisão do público.");
  await form
    .getByRole("group", { name: "Cursos contemplados", exact: true })
    .getByRole("checkbox", {
      name: "Curso do fluxo institucional",
      exact: true,
    })
    .check();
  await form
    .getByRole("group", { name: "Etapas elegíveis", exact: true })
    .getByRole("checkbox", { name: "Vínculo ativo", exact: true })
    .check();
  await form.getByLabel("Período mínimo").fill("2");
  await form.getByLabel("Período máximo").fill("4");
  await form.getByRole("button", { name: "Salvar oportunidade" }).click();
  await expect(form).toBeHidden();
  const card = page
    .getByRole("listitem")
    .filter({
      has: page.getByRole("heading", {
        name: "Monitoria com critérios conferidos",
        exact: true,
      }),
    });
  await card.getByRole("button", { name: "Revisar público" }).click();
  const audience = page.getByRole("dialog", {
    name: "Monitoria com critérios conferidos",
    exact: true,
  });
  await expect(audience).toContainText("Curso contemplado");
  await expect(audience).toContainText("Período elegível");
  await expect(audience).toContainText("Período não informado");
  const bruno = audience
    .getByRole("listitem")
    .filter({ hasText: "Bruno precisa de conferência" });
  await expect(bruno).toContainText("Precisa de conferência");
  await expect(bruno.getByRole("checkbox")).toBeDisabled();
  await audience
    .getByRole("button", { name: "Selecionar elegíveis com consentimento" })
    .click();
  await expect(audience).toContainText(
    "1 pessoa(s) revisada(s) e selecionada(s)",
  );
  await expectNoSeriousA11yViolations(
    page,
    "revisão explicável de oportunidade",
  );
  await audience
    .getByRole("button", { name: "Abrir rascunho de campanha" })
    .click();
  const draft = page.getByRole("dialog", {
    name: "Preparar rascunho de campanha",
  });
  await draft
    .getByLabel("Assunto do rascunho")
    .fill("Monitoria para o público revisado");
  await draft.getByRole("button", { name: "Salvar rascunho revisado" }).click();
  await expect(page).toHaveURL(/\/campanhas\?campanha=/);
  const campaign = page.getByRole("dialog", {
    name: "Monitoria com critérios conferidos",
    exact: true,
  });
  await expect(campaign).toContainText("Rascunho");
  await expect(campaign).toContainText("Monitoria para o público revisado");
  const campaignId = new URL(page.url()).searchParams.get("campanha");
  const saved = await (
    await page.request.get(`/api/v1/campaigns/${campaignId}`)
  ).json();
  expect(saved.approvedAt).toBeNull();
  expect(saved.recipientIds).toHaveLength(1);
  expect(saved.recipientCount).toBe(0);
  expect(
    (
      await (
        await page.request.get(`/api/v1/campaigns/${campaignId}/outbox`)
      ).json()
    ).items,
  ).toHaveLength(0);
  await page.keyboard.press("Escape");
  for (const width of [375, 800, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [
      "/",
      "/radar",
      "/oportunidades",
      "/segmentos",
      "/extensao",
      "/jornadas",
      "/automacoes",
      "/indicadores",
      "/ajustes",
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
  }
  await expectNoSeriousA11yViolations(page, "ajustes e contexto de acesso");
});
