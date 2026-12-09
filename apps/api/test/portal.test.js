import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { pool } from "@crm/database";
import {
  getApp,
  resetDatabase,
  createUser,
  loginAs,
  person,
  closeAll,
} from "./helpers.js";
const unit = "00000000-0000-0000-0000-000000000001";
after(closeAll);
async function setup() {
  const app = await getApp();
  await resetDatabase();
  await pool.query("DELETE FROM public_request_limits");
  await pool.query("DELETE FROM settings WHERE key='central_public'");
  const admin = await createUser();
  return { app, admin, call: await loginAs(admin.email) };
}
function ok(r, status = 200) {
  assert.equal(r.statusCode, status, r.body);
  return r.json();
}
async function ticket(app) {
  return ok(
    await app.inject({
      method: "POST",
      url: "/public/central",
      payload: {
        requestId: randomUUID(),
        name: "Estudante [TESTE]",
        email: "estudante@example.test",
        category: "Matrícula",
        unitId: unit,
        course: "Sistemas de Informação",
        message: "[TESTE] Como pedir ajuda com matrícula?",
        website: "",
      },
    }),
    201,
  );
}

test("fluxo Termômetro → resposta → FAQ revisada → campanha → mural público e teste de e-mail", async () => {
  const { app, call, admin } = await setup();
  await call("POST", "/v1/people", person());
  const t = await ticket(app),
    t2 = await ticket(app);
  const {
    rows: [record],
  } = await pool.query("SELECT id FROM tickets WHERE protocol=$1", [
    t.protocol,
  ]);
  const topic = ok(
    await call("POST", "/v1/central/topics", {
      unitId: unit,
      name: "Matrícula [TESTE]",
    }),
  );
  ok(
    await call("POST", `/v1/central/tickets/${record.id}/topic`, {
      topicId: topic.id,
    }),
  );
  const stats = ok(
    await call("GET", `/v1/central/thermometer?unitId=${unit}&days=30`),
  );
  assert.equal(
    stats.items.reduce((s, r) => s + r.volume, 0),
    2,
  );
  assert.equal(stats.items[0].previous, 0);
  const queue = ok(
    await call(
      "GET",
      `/v1/central/tickets?unitId=${unit}&topicId=${topic.id}&days=30`,
    ),
  );
  assert.equal(queue.items.length, 1);
  assert.equal(queue.items[0].protocol, t.protocol);
  assert.notEqual(t.protocol, t2.protocol);
  ok(
    await call("POST", `/v1/central/tickets/${record.id}/update`, {
      ownerId: admin.id,
      status: "resolved",
      answer: "[TESTE] Procure a secretaria para solicitar a declaração.",
    }),
  );
  const a = ok(
    await call("POST", "/v1/central/articles/from-ticket/" + record.id, {}),
  );
  assert.equal(ok(await app.inject({ url: "/public/guide" })).items.length, 0);
  const data = {
    unitId: unit,
    title: "Solicitar declaração [TESTE]",
    body: "[TESTE] Consulte a secretaria acadêmica.",
    sector: "Secretaria [TESTE]",
    category: "Matrícula",
    officialUrl: "https://www.upe.br/",
    status: "published",
  };
  assert.equal(
    (await call("PUT", "/v1/central/articles/" + a.id, data)).statusCode,
    400,
  );
  ok(
    await call("PUT", "/v1/central/articles/" + a.id, {
      ...data,
      reviewed: true,
    }),
  );
  assert.equal(
    ok(await app.inject({ url: "/public/guide?q=declara" })).items.length,
    1,
  );
  const c = ok(
    await call("POST", "/v1/central/articles/" + a.id + "/campaign", {}),
  );
  const campaign = ok(await call("GET", "/v1/campaigns/" + c.id));
  assert.deepEqual(campaign.audiences, ["students"]);
  assert.deepEqual(campaign.unitIds, [unit]);
  assert.equal(ok(await app.inject({ url: "/public/board" })).items.length, 0);
  const pub = {
    status: "published",
    isPublic: true,
    reviewed: true,
    topic: "Matrícula",
    course: "Sistemas de Informação",
  };
  ok(await call("PUT", "/v1/campaigns/" + c.id + "/publication", pub));
  const board = ok(await app.inject({ url: "/public/board" }));
  assert.equal(board.items.length, 1);
  assert.equal(board.items[0].body, data.body);
  assert.equal(board.items[0].reply_email, undefined);
  ok(
    await call("POST", "/v1/campaigns/" + c.id + "/test-email", {
      email: "autorizado@example.test",
    }),
  );
  assert.equal(
    ok(await call("GET", "/v1/campaigns/" + c.id + "/deliveries")).items.length,
    1,
  );
  ok(
    await call("PUT", "/v1/campaigns/" + c.id + "/publication", {
      ...pub,
      status: "archived",
    }),
  );
  assert.equal(ok(await app.inject({ url: "/public/board" })).items.length, 0);
});

test("permissões por unidade e perfil protegem artigos, indicadores, reservas e respostas individuais", async () => {
  const { app, call } = await setup();
  const {
    rows: [other],
  } = await pool.query(
    "INSERT INTO institution_units(name) VALUES($1) RETURNING id",
    ["Campus restrito " + randomUUID()],
  );
  const viewer = await createUser({
      email: "viewer@example.test",
      role: "viewer",
    }),
    read = await loginAs(viewer.email);
  assert.equal(
    (await read("GET", "/v1/central/thermometer?unitId=" + other.id))
      .statusCode,
    403,
  );
  assert.equal(
    (await read("POST", "/v1/central/articles", {})).statusCode,
    403,
  );
  const a = ok(
    await call("POST", "/v1/central/articles", {
      unitId: other.id,
      title: "Restrito",
      body: "Texto",
      category: "",
      sector: "Setor",
      officialUrl: "",
      status: "published",
      reviewed: true,
    }),
  );
  assert.equal(ok(await app.inject({ url: "/public/guide" })).items.length, 0);
  assert.equal(
    (await read("PUT", "/v1/central/articles/" + a.id, { status: "archived" }))
      .statusCode,
    403,
  );
  const p = ok(
    await call("POST", "/v1/central/polls", {
      unitId: unit,
      title: "Escuta",
      question: "Como foi?",
      options: ["Bom", "Melhorar"],
      published: true,
    }),
  );
  assert.equal(
    (await read("GET", "/v1/central/polls/" + p.id + "/responses")).statusCode,
    403,
  );
});

test("última vaga concorrente tem somente uma confirmação; cancelamento libera vaga e cancela lembrete", async () => {
  const { app, call } = await setup();
  const t = await ticket(app),
    token = t.testLink.split("#")[1];
  const s = ok(
    await call("POST", "/v1/central/slots", {
      unitId: unit,
      service: "Matrícula [TESTE]",
      sector: "Secretaria",
      startsAt: new Date(Date.now() + 72 * 3600000).toISOString(),
      endsAt: new Date(Date.now() + 73 * 3600000).toISOString(),
      capacity: 1,
      published: true,
    }),
  );
  const reserve = (email) =>
    app.inject({
      method: "POST",
      url: "/public/bookings",
      payload: {
        requestId: randomUUID(),
        slotId: s.id,
        name: "Pessoa [TESTE]",
        email,
        ticketToken: token,
      },
    });
  const outcomes = await Promise.all(Array.from({length:12},(_,i)=>reserve(`disputa${i}@example.test`)));
  assert.equal(outcomes.filter(r=>r.statusCode===201).length,1);
  assert.equal(outcomes.filter(r=>r.statusCode===409).length,11);
  const winner = outcomes.find((r) => r.statusCode === 201).json();
  const {
    rows: [b],
  } = await pool.query("SELECT * FROM service_bookings WHERE id=$1", [
    winner.id,
  ]);
  assert.ok(b.ticket_id);
  const { rows: mail } = await pool.query(
    "SELECT * FROM mail_queue WHERE booking_id=$1",
    [b.id],
  );
  assert.equal(mail.length, 2);
  assert.equal(
    ok(await app.inject({ url: "/public/slots" })).items[0].available,
    0,
  );
  ok(
    await app.inject({
      method: "POST",
      url: "/public/bookings/cancel",
      payload: { token: winner.token },
    }),
  );
  assert.equal(
    ok(await app.inject({ url: "/public/slots" })).items[0].available,
    1,
  );
  assert.equal(
    (
      await pool.query(
        "SELECT count(*)::int AS n FROM mail_queue WHERE booking_id=$1 AND status='skipped'",
        [b.id],
      )
    ).rows[0].n,
    2,
  );
  ok(await reserve("c@example.test"), 201);
});

test("escuta agrega votos, bloqueia repetição no aparelho e prepara devolutiva sem publicar respostas privadas", async () => {
  const { app, call } = await setup();
  const t = await ticket(app);
  const {
    rows: [record],
  } = await pool.query("SELECT id FROM tickets WHERE protocol=$1", [
    t.protocol,
  ]);
  const p = ok(
    await call("POST", "/v1/central/polls", {
      unitId: unit,
      title: "Matrícula [TESTE]",
      question: "A orientação ajudou?",
      options: ["Sim", "Não"],
      ticketId: record.id,
      published: true,
    }),
  );
  const available = async (token) =>
    ok(
      await app.inject({
        method: "POST",
        url: "/public/polls",
        payload: { ticketToken: token || "" },
      }),
    );
  assert.equal((await available()).items.length, 0);
  const token = t.testLink.split("#")[1];
  assert.equal((await available(token)).items.length, 1);
  const payload = {
    voterId: randomUUID(),
    ticketToken: token,
    choice: 0,
    comment: "[TESTE] Precisamos de exemplos claros.",
  };
  for (let i = 0; i < 2; i++)
    ok(
      await app.inject({
        method: "POST",
        url: "/public/polls/" + p.id + "/vote",
        payload,
      }),
    );
  const result = ok(
    await call("GET", "/v1/central/polls/" + p.id + "/results"),
  );
  assert.equal(result.items[0].total, 1);
  assert.equal(
    ok(await call("GET", "/v1/central/polls/" + p.id + "/responses")).items
      .length,
    1,
  );
  const c = ok(
    await call("POST", "/v1/central/polls/" + p.id + "/feedback", {
      heard: "[TESTE] Dúvidas sobre documentos",
      done: "[TESTE] Publicamos uma orientação",
    }),
  );
  ok(
    await call("PUT", "/v1/campaigns/" + c.id + "/publication", {
      status: "published",
      isPublic: true,
      reviewed: true,
    }),
  );
  const board = ok(await app.inject({ url: "/public/board" }));
  assert.match(board.items[0].body, /O que ouvimos/);
  assert.match(board.items[0].body, /O que foi feito/);
  assert.doesNotMatch(board.items[0].body, /Precisamos de exemplos claros/);
});
