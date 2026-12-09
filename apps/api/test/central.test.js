import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { pool } from "@crm/database";
import { dispatchMail } from "@crm/database/mail";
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
test("Central pública registra protocolo, reenvio idempotente e link privado sem expor outros atendimentos", async () => {
  const { app, call, admin } = await setup();
  const config = await app.inject({ url: "/public/central" });
  assert.equal(config.statusCode, 200);
  assert.match(config.headers["cache-control"], /no-store/);
  const body = {
    requestId: randomUUID(),
    name: "Ana Estudante",
    email: "ana@example.test",
    message: "Como confirmar minha matrícula?",
    category: "Matrícula",
    unitId: unit,
    course: "SI",
    website: "",
  };
  const first = await app.inject({
    method: "POST",
    url: "/public/central",
    payload: body,
  });
  assert.equal(first.statusCode, 201, first.body);
  const result = first.json();
  assert.match(result.protocol, /^UPE-/);
  assert.ok(result.testLink);
  const again = await app.inject({
    method: "POST",
    url: "/public/central",
    payload: body,
  });
  assert.equal(again.json().protocol, result.protocol);
  assert.equal(
    (
      await pool.query(
        "SELECT count(*)::int AS n FROM tickets WHERE protocol=$1",
        [result.protocol],
      )
    ).rows[0].n,
    1,
  );
  const token = result.testLink.split("#")[1];
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url: "/public/central/access",
        payload: { token: "x".repeat(43) },
      })
    ).statusCode,
    404,
  );
  const access = await app.inject({
    method: "POST",
    url: "/public/central/access",
    payload: { token },
  });
  assert.equal(access.json().messages[0].body, body.message);
  assert.equal(access.json().access_hash, undefined);
  const list = (await call("GET", "/v1/central/tickets?unitId=" + unit)).json();
  const t = list.items[0];
  assert.equal(t.access_hash, undefined);
  assert.equal(
    (
      await call("POST", `/v1/central/tickets/${t.id}/update`, {
        ownerId: admin.id,
        status: "resolved",
        answer: "Consulte a orientação da escolaridade.",
      })
    ).statusCode,
    200,
  );
  const updated = (
    await app.inject({
      method: "POST",
      url: "/public/central/access",
      payload: { token },
    })
  ).json();
  assert.equal(updated.status, "resolved");
  assert.equal(updated.messages.length, 2);
  assert.equal(
    (
      await pool.query(
        "SELECT count(*)::int AS n FROM mail_queue WHERE ticket_id=$1",
        [t.id],
      )
    ).rows[0].n,
    2,
  );
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url: "/public/central",
        payload: { ...body, requestId: randomUUID(), email: "inválido" },
      })
    ).statusCode,
    400,
  );
});
test("público combina vínculos, deduplica endereços e exige confirmação atualizada antes de programar", async () => {
  const { call } = await setup();
  const p = (
    await call("POST", "/v1/people", person({ name: "Estudante e docente" }))
  ).json();
  await pool.query(
    `INSERT INTO person_relationships(person_id,unit_id,type,stage,course,period,current) VALUES($1,$2,'Docente','Vínculo ativo','Sistemas de Informação',3,true)`,
    [p.id, unit],
  );
  await call(
    "POST",
    "/v1/people",
    person({
      name: "Sem consentimento",
      email: "outro@upe.br",
      personal: "outro@example.test",
      consent: false,
    }),
  );
  const draft = {
    title: "Aviso acadêmico",
    subject: "Olá {{primeiro_nome}}",
    body: "Informação para seu curso.",
    audiences: ["students", "teachers"],
    unitIds: [unit],
    courses: ["Sistemas de Informação"],
    minPeriod: 2,
    maxPeriod: 5,
  };
  const preview = (await call("POST", "/v1/campaigns/preview", draft)).json();
  assert.equal(preview.total, 1);
  assert.equal(preview.stats.noConsent, 1);
  const campaign = (await call("POST", "/v1/campaigns", draft)).json();
  const schedule = {
    scheduledAt: new Date(Date.now() + 60000).toISOString(),
    audienceFingerprint: "obsoleto",
  };
  assert.equal(
    (await call("POST", `/v1/campaigns/${campaign.id}/schedule`, schedule))
      .statusCode,
    409,
  );
  assert.equal(
    (
      await call("POST", `/v1/campaigns/${campaign.id}/schedule`, {
        ...schedule,
        audienceFingerprint: preview.fingerprint,
      })
    ).statusCode,
    200,
  );
  assert.equal(
    (
      await pool.query(
        "SELECT count(*)::int AS n FROM campaign_recipients WHERE campaign_id=$1",
        [campaign.id],
      )
    ).rows[0].n,
    1,
  );
});
test("modo de teste registra falha transitória e recuperação sem criar duas mensagens", async () => {
  const { app } = await setup();
  const body = {
    requestId: randomUUID(),
    name: "Teste",
    email: "falha@example.test",
    message: "Dúvida de teste",
    category: "Outros",
    unitId: unit,
  };
  await app.inject({ method: "POST", url: "/public/central", payload: body });
  const {
    rows: [j],
  } = await pool.query(
    `UPDATE jobs SET status='running',locked_by='test',lock_token=gen_random_uuid() WHERE id=(SELECT id FROM jobs WHERE type='mail.dispatch' ORDER BY created_at DESC LIMIT 1) RETURNING *`,
  );
  const old = process.env.MAIL_TEST_FAIL_ONCE;
  process.env.MAIL_TEST_FAIL_ONCE = "falha@example.test";
  try {
    await assert.rejects(
      dispatchMail(j, { signal: new AbortController().signal }),
      /transitória/,
    );
    await dispatchMail(j, { signal: new AbortController().signal });
    await dispatchMail(j, { signal: new AbortController().signal });
  } finally {
    if (old === undefined) delete process.env.MAIL_TEST_FAIL_ONCE;
    else process.env.MAIL_TEST_FAIL_ONCE = old;
  }
  const {
    rows: [m],
  } = await pool.query("SELECT status,attempts FROM mail_queue WHERE id=$1", [
    j.payload.mailId,
  ]);
  assert.equal(m.status, "test");
  assert.equal(m.attempts, 2);
});
test("permissões, categorias, unidade restrita e limites de spam são aplicados no servidor", async () => {
  const { app, call } = await setup();
  await createUser({ email: "consulta@upe.br", role: "viewer" });
  const viewer = await loginAs("consulta@upe.br");
  assert.equal(
    (await viewer("PUT", "/v1/central/settings", {})).statusCode,
    403,
  );
  const {
    rows: [u],
  } = await pool.query(
    "INSERT INTO institution_units(name) VALUES($1) RETURNING id",
    ["Unidade restrita " + randomUUID()],
  );
  await call("PUT", "/v1/central/settings", {
    email: "central@example.test",
    baseUrl: "https://central.example.test",
    unitIds: [unit, u.id],
  });
  const body = {
    requestId: randomUUID(),
    name: "Teste",
    email: "t@example.test",
    message: "Acompanhamento",
    category: "Outros",
    unitId: u.id,
  };
  await app.inject({ method: "POST", url: "/public/central", payload: body });
  assert.equal(
    (await viewer("GET", "/v1/central/tickets?unitId=" + u.id)).statusCode,
    403,
  );
  assert.equal((await viewer("GET", "/v1/tickets")).json().items.length, 0);
  for (let i = 0; i < 9; i++)
    await app.inject({
      method: "POST",
      url: "/public/central",
      payload: { ...body, requestId: randomUUID(), website: "bot" },
    });
  assert.equal(
    (
      await app.inject({
        method: "POST",
        url: "/public/central",
        payload: body,
      })
    ).statusCode,
    429,
  );
});
