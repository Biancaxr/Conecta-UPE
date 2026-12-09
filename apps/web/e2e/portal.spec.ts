import { test, expect } from "@playwright/test";
import {
  expectNoHorizontalOverflow,
  expectNoSeriousA11yViolations,
} from "./helpers";
test.skip(!process.env.E2E_STACK_URL, "Exige stack Docker isolado.");
test.use({ baseURL: process.env.E2E_STACK_URL });
test("QR/Central → Termômetro → FAQ → aviso → mural, reserva cancelada e devolutiva", async ({
  page,
  browser,
}) => {
  test.setTimeout(180000);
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
  const unit = "00000000-0000-0000-0000-000000000001";
  const req = page.request;
  async function post(path: string, data: unknown) {
    const r = await req.post("/api" + path, { data });
    expect(r.ok(), await r.text()).toBeTruthy();
    return r.json();
  }
  const mobile = await browser.newContext({
      viewport: { width: 375, height: 850 },
    }),
    student = await mobile.newPage();
  try {
    await student.goto("/central/");
    await student.getByLabel("Nome", { exact: true }).fill("Aluno [TESTE]");
    await student
      .getByLabel("E-mail para resposta")
      .fill("portal@example.test");
    await student
      .getByRole("textbox", { name: "Mensagem", exact: true })
      .fill("[TESTE] Como pedir uma declaração?");
    await student
      .getByRole("button", { name: "Enviar dúvida e gerar protocolo" })
      .click();
    await expect(
      student.getByRole("heading", { name: "Dúvida recebida" }),
    ).toBeVisible();
    const queue = await req.get("/api/v1/central/tickets?unitId=" + unit);
    const ticket = (await queue.json()).items.find(
      (t: { requester: string }) => t.requester === "Aluno [TESTE]",
    );
    expect(ticket).toBeTruthy();
    const me = await req.get("/api/v1/auth/me");
    const user = (await me.json()).user;
    await post("/v1/central/tickets/" + ticket.id + "/update", {
      ownerId: user.id,
      status: "resolved",
      answer: "[TESTE] Consulte a secretaria para solicitar a declaração.",
    });
    await page.goto("/orientacao");
    await expect(
      page.getByRole("heading", { name: "Assuntos mais frequentes" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Abrir fila" }).first().click();
    await expect(
      page.getByText("Aluno [TESTE]", { exact: false }).first(),
    ).toBeVisible();
    await page
      .getByRole("button", { name: new RegExp(ticket.protocol) })
      .click();
    await page
      .getByRole("button", { name: "Transformar resposta em rascunho de FAQ" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Orientações por serviço" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Abrir orientação" }).last().click();
    await page
      .getByLabel("Título do serviço ou pergunta")
      .fill("Solicitar declaração [TESTE]");
    await page.getByLabel("Setor responsável").fill("Secretaria [TESTE]");
    await page.getByLabel("Situação da orientação").selectOption("published");
    await page.getByLabel("Revisei a orientação", { exact: false }).check();
    await page.getByRole("button", { name: "Salvar orientação" }).click();
    await expect(
      page.getByText("Publicado · Secretaria [TESTE]"),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Criar aviso", exact: true })
      .last()
      .click();
    await expect(page.getByLabel("Nome do aviso")).toHaveValue(
      "Solicitar declaração [TESTE]",
    );
    await expect(
      page.getByLabel("Somente estudantes", { exact: true }),
    ).toBeChecked();
    await page.getByLabel("Este conteúdo pode ser público").check();
    await page.getByLabel("Tema do mural").fill("Documentos [TESTE]");
    await page.getByLabel("Revisei a versão pública", { exact: false }).check();
    await page
      .getByRole("button", { name: "Publicar no mural", exact: true })
      .click();
    await expect(page.getByText(/Aviso publicado no mural/)).toBeVisible();
    await page
      .getByLabel("E-mail de teste autorizado")
      .fill("autorizado@example.test");
    await page
      .getByRole("button", { name: "Enfileirar e-mail de teste", exact: true })
      .click();
    await expect(
      page.getByText("Registrado em teste · sem envio externo").first(),
    ).toBeVisible({ timeout: 20000 });
    await student.goto("/central/");
    await student.getByLabel("Buscar pergunta ou serviço").fill("declaração");
    await student
      .getByText("Solicitar declaração [TESTE]", { exact: true })
      .click();
    await expect(
      student.getByText(
        "[TESTE] Consulte a secretaria para solicitar a declaração.",
      ),
    ).toBeVisible();
    await student
      .getByRole("button", { name: "Mural acadêmico", exact: true })
      .click();
    await expect(
      student.getByRole("heading", { name: "Solicitar declaração [TESTE]" }),
    ).toBeVisible();
    await expectNoHorizontalOverflow(student);
    await expectNoSeriousA11yViolations(student, "Mural mobile");
    const slot = await post("/v1/central/slots", {
      unitId: unit,
      service: "Atendimento [TESTE]",
      sector: "Secretaria",
      startsAt: new Date(Date.now() + 72 * 3600000).toISOString(),
      endsAt: new Date(Date.now() + 73 * 3600000).toISOString(),
      capacity: 1,
      published: true,
    });
    await student
      .getByRole("button", { name: "Plantões", exact: true })
      .click();
    await student.getByLabel("Horário disponível").selectOption(slot.id);
    await student.getByLabel("Nome para a reserva").fill("Aluno [TESTE]");
    await student
      .getByLabel("E-mail para a reserva")
      .fill("reserva@example.test");
    await student.getByRole("button", { name: "Confirmar reserva" }).click();
    await expect(
      student.getByRole("heading", {
        name: "Sua reserva: Atendimento [TESTE]",
      }),
    ).toBeVisible();
    await student
      .getByRole("button", { name: "Cancelar reserva e liberar vaga" })
      .click();
    await expect(
      student.getByText("Reserva cancelada. A vaga foi liberada."),
    ).toBeVisible();
    const poll = await post("/v1/central/polls", {
      unitId: unit,
      title: "Escuta [TESTE]",
      question: "A orientação ajudou?",
      options: ["Sim", "Não"],
      published: true,
    });
    await student
      .getByRole("button", { name: "Escuta acadêmica", exact: true })
      .click();
    await student.getByLabel("A orientação ajudou?").selectOption("0");
    await student.getByRole("button", { name: "Enviar opinião" }).click();
    await expect(
      student.getByText("Resposta registrada. Obrigado por participar."),
    ).toBeVisible();
    await page.goto("/orientacao?aba=escuta");
    await page.getByRole("button", { name: "Ver resultados" }).first().click();
    await expect(page.getByText("Sim: 1", { exact: true })).toBeVisible();
    await page
      .getByRole("textbox", { name: "O que ouvimos", exact: true })
      .fill("[TESTE] Falta de orientação");
    await page
      .getByRole("textbox", { name: "O que foi feito", exact: true })
      .fill("[TESTE] Publicamos o Guia");
    await page
      .getByRole("button", { name: "Preparar devolutiva no mural" })
      .click();
    await page.getByLabel("Este conteúdo pode ser público").check();
    await page.getByLabel("Revisei a versão pública", { exact: false }).check();
    await page
      .getByRole("button", { name: "Publicar no mural", exact: true })
      .click();
    await expect(page.getByText(/Aviso publicado no mural/)).toBeVisible();
    await student.goto("/central/?aba=mural");
    await expect(
      student.getByRole("heading", { name: "Devolutiva: Escuta [TESTE]" }),
    ).toBeVisible();
    await expect(student.getByText(/O que ouvimos/)).toBeVisible();
    await page.setViewportSize({ width: 375, height: 850 });
    await page.goto("/orientacao?aba=guia");
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousA11yViolations(page, "Guia da equipe mobile");
    expect(poll.id).toBeTruthy();
  } finally {
    await mobile.close();
  }
});
