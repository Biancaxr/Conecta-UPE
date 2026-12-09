import { test, expect, type Page } from "@playwright/test";
import {
  expectNoHorizontalOverflow,
  expectNoSeriousA11yViolations,
  collectPageErrors,
} from "./helpers";
test.skip(!process.env.E2E_STACK_URL, "Exige stack com seed demonstrativo.");
test.use({ baseURL: process.env.E2E_STACK_URL });
test.describe.configure({ mode: "serial" });
async function open(page: Page, tab = "campanhas") {
  page.setDefaultTimeout(15000);
  await page.goto("/entrar");
  await page
    .getByLabel("E-mail institucional")
    .fill(process.env.E2E_ADMIN_EMAIL!);
  await page
    .getByLabel("Senha", { exact: true })
    .fill(process.env.E2E_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Entrar no ambiente" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Início", exact: true }),
  ).toBeVisible();
  await page.goto("/demonstracao?aba=" + tab);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Laboratório de demonstração",
    }),
  ).toBeVisible();
  const back = page.getByRole("button", {
    name: "Voltar à equipe",
    exact: true,
  });
  if (await back.isVisible()) await back.click();
  await page
    .getByRole("button", { name: "Restaurar cenário", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Confirmar restauração", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeHidden();
}
test("cartão, público, aprovação, falha, recuperação e recorrência sem duplicidade", async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors = collectPageErrors(page);
  await open(page);
  await page
    .getByLabel("Título do cartão", { exact: true })
    .fill("Celebrando sua trajetória");
  await page.getByRole("button", { name: "Salvar modelo do cenário" }).click();
  await expect(page.getByLabel("Prévia do cartão")).toContainText(
    "Celebrando sua trajetória",
  );
  await page
    .getByRole("button", { name: "Selecionar elegíveis da prévia" })
    .click();
  await page
    .getByLabel("Nome da campanha demonstrativa")
    .fill("Campanha de apresentação");
  await page.getByRole("button", { name: "Criar rascunho simulado" }).click();
  await page
    .getByRole("button", {
      name: "Aprovar Campanha de apresentação",
      exact: true,
    })
    .click();
  await page
    .getByRole("button", {
      name: "Simular envio de Campanha de apresentação",
      exact: true,
    })
    .click();
  await expect(
    page.getByText("Falha temporária simulada", { exact: false }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /Tentar novamente para/ })
    .first()
    .click();
  await expect(
    page.getByText("Entrega simulada após nova tentativa", { exact: false }),
  ).toBeVisible();
  const count = (await (await page.request.get("/api/v1/demo")).json()).state
    .messages.length;
  await page
    .getByRole("button", {
      name: "Simular envio de Campanha de apresentação",
      exact: true,
    })
    .click();
  await expect
    .poll(
      async () =>
        (await (await page.request.get("/api/v1/demo")).json()).state.messages
          .length,
    )
    .toBe(count);
  await page.getByRole("link", { name: "Recorrências", exact: true }).click();
  await page
    .getByRole("button", { name: "Gerar ocorrências da data simulada" })
    .click();
  const generated = (await (await page.request.get("/api/v1/demo")).json())
    .state.campaigns.length;
  await page
    .getByRole("button", { name: "Gerar ocorrências da data simulada" })
    .click();
  await expect
    .poll(
      async () =>
        (await (await page.request.get("/api/v1/demo")).json()).state.campaigns
          .length,
    )
    .toBe(generated);
  await page
    .getByRole("link", { name: "Campanhas e cartões", exact: true })
    .click();
  await expectNoSeriousA11yViolations(page, "campanhas simuladas");
  await page.evaluate(()=>window.scrollTo(0,0));
  await page.screenshot({
    path: "test-results/apresentacao-campanhas.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
test("aluno registra dúvida, pedido e feedback; equipe responde, publica e protege públicos", async ({
  page,
}) => {
  test.setTimeout(120000);
  await open(page, "atendimento");
  await page.getByRole("button", { name: "Abrir visão do aluno" }).click();
  await page
    .getByLabel("Assunto da dúvida")
    .fill("Documentação para matrícula");
  await page.getByLabel("Sua dúvida").fill("Quais documentos devo apresentar?");
  await page
    .getByRole("button", { name: "Registrar dúvida demonstrativa" })
    .click();
  await expect(page.getByText("Protocolo:", { exact: false })).toBeVisible();
  await page
    .getByLabel("Título da divulgação")
    .fill("Oficina proposta pelos alunos");
  await page
    .getByLabel("Conteúdo solicitado")
    .fill("Uma oficina demonstrativa de tecnologia.");
  await page
    .getByLabel("Motivo e público de interesse")
    .fill("Interesse dos estudantes");
  await page
    .getByRole("button", { name: "Enviar pedido para revisão" })
    .click();
  await page
    .getByLabel("Ação ou evento", { exact: true })
    .fill("Oficina de extensão");
  await page.getByLabel("Seu feedback").fill("Gostaria de mais encontros.");
  await page.getByLabel("Apresentar como anônimo").check();
  await page
    .getByRole("button", { name: "Registrar feedback demonstrativo" })
    .click();
  await page.getByRole("button", { name: "Voltar à equipe" }).click();
  await page
    .getByLabel("Resposta para Documentação para matrícula")
    .fill("Consulte a orientação publicada.");
  await page.getByRole("button", { name: "Responder e concluir" }).click();
  await page
    .getByLabel("Título do comunicado", { exact: true })
    .fill("Aviso exclusivo aos docentes");
  await page.getByLabel("Texto do comunicado").fill("Reunião de planejamento.");
  await page.getByLabel("Público do comunicado").selectOption("Docente");
  await page
    .getByLabel("Permitir exibição pública na TV (somente público geral)")
    .check();
  await page
    .getByRole("button", { name: "Publicar comunicado demonstrativo" })
    .click();
  await page
    .getByRole("link", { name: "Divulgação e feedback", exact: true })
    .click();
  await page
    .getByLabel("Justificativa para Oficina proposta pelos alunos")
    .fill("Divulgação pertinente ao público.");
  await page.getByRole("button", { name: "Registrar decisão" }).click();
  await expect(page.getByText("Anônimo ·", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "TV do campus", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "TV do campus · Demonstração",
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Aviso exclusivo aos docentes", { exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Abrir visão do aluno" }).click();
  await expect(
    page.getByText(
      "Resposta: Cons ulte a orientação publicada.".replace(
        "Cons ulte",
        "Consulte",
      ),
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page.getByText("Aviso exclusivo aos docentes", { exact: true }),
  ).toHaveCount(0);
  await expectNoSeriousA11yViolations(page, "visão do aluno");
});
test("processos, egresso, pesquisa, restauração e telas responsivas", async ({
  page,
}) => {
  test.setTimeout(180000);
  await open(page, "processos");
  const originalPeople=(await (await page.request.get("/api/v1/demo")).json()).state.people.length;
  const first = page.locator("article").first();
  await first
    .getByLabel(/Motivo da alteração/)
    .fill("Transferência para continuidade do setor");
  await first.getByLabel(/Etapa de/).selectOption("in_progress");
  await first
    .getByRole("button", { name: "Registrar mudança no processo" })
    .click();
  await expect(first).toContainText("Transferência para continuidade do setor");
  await page
    .getByRole("link", { name: "Jornada e egressos", exact: true })
    .click();
  const egresso = page.getByRole("button", {
    name: "Simular convite de pesquisa para Diego Alves",
    exact: true,
  });
  const diego=page.locator('article').filter({has:page.getByRole('heading',{name:/Diego Alves/})});
  await diego.getByLabel('Próxima etapa de Diego Alves').selectOption('Egresso');
  await diego.getByRole('button',{name:'Registrar vínculo na trajetória'}).click();
  await egresso.click();
  await page
    .getByLabel("Pessoa demonstrativa")
    .selectOption({ label: "Diego Alves" });
  await page.getByRole("button", { name: "Abrir visão do aluno" }).click();
  await page
    .getByLabel("Situação profissional", { exact: true })
    .selectOption("Empregado");
  await page
    .getByLabel("Como está sua trajetória?")
    .fill("Trabalhando na área de tecnologia.");
  await page
    .getByRole("button", { name: "Responder pesquisa fictícia" })
    .click();
  await expect(
    page.getByText("Trabalhando na área de tecnologia.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Voltar à equipe" }).click();
  await expect(
    page.getByText("Resposta preservada: Empregado", { exact: false }),
  ).toBeVisible();
  for (const width of [375, 800, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const tab of [
      "campanhas",
      "rotinas",
      "processos",
      "atendimento",
      "egressos",
      "participacao",
      "tv",
    ]) {
      await page.goto("/demonstracao?aba=" + tab);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
  }
  await expectNoSeriousA11yViolations(page, "TV demonstrativa");
  await page
    .getByRole("button", { name: "Restaurar cenário", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Confirmar restauração", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeHidden();
  const after = (await (await page.request.get("/api/v1/demo")).json()).state;
  expect(after.surveys).toHaveLength(0);
  expect(after.messages).toHaveLength(0);
  expect(after.tasks[0].history).toHaveLength(1);
  expect(after.people).toHaveLength(originalPeople);
  await page.goto("/historico");
  await expect(page).toHaveURL(/\/processos$/);
  await expect(page.getByRole("heading", {level:1,name:"Processos e tarefas"})).toBeVisible();
});
