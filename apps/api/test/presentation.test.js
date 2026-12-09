import { test, after } from "node:test";
import assert from "node:assert/strict";
import { pool } from "@crm/database";
import {
  getApp,
  resetDatabase,
  createUser,
  loginAs,
  closeAll,
} from "./helpers.js";
import { initialScenario, act, view } from "../src/demo/scenario.js";
after(closeAll);
const admin = { id: "admin", name: "Administrador Demo", role: "admin" };
function scenario() {
  return initialScenario(
    [
      {
        id: "ana",
        name: "Ana · Demo",
        relationship_type: "Discente",
        journey_stage: "Egresso",
        course_or_department: "SI",
        communication_consent: true,
        birth_date: "2000-12-01",
        joined_at: "2020-12-01",
        personal_email: "ana@example.test",
      },
      {
        id: "bruno",
        name: "Bruno · Demo",
        relationship_type: "Docente",
        journey_stage: "Vínculo ativo",
        course_or_department: "SI",
        communication_consent: true,
        birth_date: "2000-02-29",
        joined_at: "2023-03-01",
        institutional_email: "bruno@example.test",
      },
    ],
    [
      {
        id: "task",
        title: "Documentos",
        status: "todo",
        owner_label: "Equipe",
      },
    ],
    "2026-12-01",
  );
}
test("recorrências, aprovação, entrega simulada e nova tentativa preservam unicidade e modelos aprovados", () => {
  const s = scenario();
  act(s, "generate", {}, admin);
  const count = s.campaigns.length;
  assert.equal(count, 3);
  act(s, "generate", {}, admin);
  assert.equal(s.campaigns.length, count);
  const c = s.campaigns.find((c) => c.recipientIds.length === 2);
  assert.throws(() => act(s, "campaign.send", { id: c.id }, admin));
  assert.throws(() =>
    act(s, "campaign.approve", { id: c.id }, { ...admin, role: "manager" }),
  );
  act(s, "campaign.approve", { id: c.id }, admin);
  act(s, "campaign.send", { id: c.id }, admin);
  assert.equal(s.messages.length, 2);
  act(s, "campaign.send", { id: c.id }, admin);
  assert.equal(s.messages.length, 2);
  const failed = s.messages.find((m) => m.status === "failed");
  act(s, "message.retry", { id: failed.id }, admin);
  assert.equal(failed.status, "delivered");
  assert.equal(failed.attempts, 2);
  assert.throws(() => act(s, "message.retry", { id: failed.id }, admin));
  act(s, "template", { ...s.template, title: "Novo cartão" }, admin);
  assert.notEqual(c.card.title, s.template.title);
  act(s, "date", { date: "2027-02-28" }, admin);
  act(s, "generate", {}, admin);
  assert.ok(s.campaigns.some((c) => c.key === "birthday:bruno:2027-02-28"));
  assert.throws(() => act(s, "date", { date: "2026-02-30" }, admin));
});
test("visão do aluno filtra dados e bloqueia respostas alheias, mantém trajetória e feedback anônimo", () => {
  const s = scenario();
  act(s, "survey.invite", { id: "ana" }, admin);
  act(s, "persona", { persona: "student", studentId: "ana" }, admin);
  act(
    s,
    "ticket.create",
    { title: "Matrícula", body: "Como confirmar?" },
    admin,
  );
  act(
    s,
    "request.create",
    { title: "Evento", body: "Oficina", reason: "Divulgação acadêmica" },
    admin,
  );
  act(
    s,
    "feedback.create",
    { subject: "Oficina", body: "Muito útil", anonymous: true },
    admin,
  );
  assert.equal(s.feedback[0].personId, undefined);
  assert.equal(s.feedback[0].author, "Anônimo");
  act(
    s,
    "survey.respond",
    {
      id: s.surveys[0].id,
      employment: "Empregado",
      comment: "Atuando em tecnologia",
    },
    admin,
  );
  assert.throws(() =>
    act(
      s,
      "survey.respond",
      { id: s.surveys[0].id, employment: "Estudando" },
      admin,
    ),
  );
  assert.throws(() => act(s, "generate", {}, admin));
  act(s, "persona", { persona: "student", studentId: "bruno" }, admin);
  assert.equal(view(s).tickets.length, 0);
  assert.equal(view(s).surveys.length, 0);
  assert.equal(view(s).requests.length, 0);
  assert.equal(view(s).people.length, 1);
  assert.throws(() =>
    act(
      s,
      "survey.respond",
      { id: s.surveys[0].id, employment: "Empregado" },
      admin,
    ),
  );
  act(s, "persona", { persona: "team" }, admin);
  assert.throws(() =>
    act(
      s,
      "request.review",
      { id: s.requests[0].id, status: "approved", answer: "Publicar" },
      { ...admin, role: "manager" },
    ),
  );
  act(
    s,
    "task.update",
    {
      id: "task",
      status: "in_progress",
      owner: "Outra equipe",
      reason: "Continuidade",
    },
    admin,
  );
  assert.equal(s.tasks[0].history.length, 2);
  act(
    s,
    "ticket.reply",
    { id: s.tickets[0].id, owner: "RH", answer: "Documentação conferida." },
    admin,
  );
  assert.equal(s.tickets[0].status, "resolved");
  act(
    s,
    "request.review",
    {
      id: s.requests[0].id,
      status: "approved",
      answer: "Conteúdo pertinente.",
    },
    admin,
  );
  assert.ok(s.notices.some((n) => n.requestId === s.requests[0].id));
  act(
    s,
    "person.stage",
    { id: "ana", stage: "Pós-graduação", course: "SI" },
    admin,
  );
  assert.equal(s.people[0].links.length, 2);
  assert.equal(s.people[0].responses.length, 1);
});
test("cenários persistem por operador e restauração preserva cadastros, permissões e auditoria", async () => {
  await getApp();
  await resetDatabase();
  const u = await createUser();
  const other = await createUser({ email: "outra@upe.br" });
  await createUser({ email: "consulta@upe.br", role: "viewer" });
  const {
    rows: [p],
  } = await pool.query(
    `INSERT INTO people(id,name,relationship_type,journey_stage,course_or_department,institutional_email,communication_consent) VALUES('de000000-0000-4000-8000-000000000100','Ana Demo','Discente','Vínculo ativo','SI','ana@example.test',true) RETURNING id`,
  );
  const call = await loginAs(u.email),
    otherCall = await loginAs(other.email),
    viewer = await loginAs("consulta@upe.br");
  assert.equal((await viewer("GET", "/v1/demo")).statusCode, 403);
  assert.equal((await call("GET", "/v1/demo")).statusCode, 200);
  assert.equal((await otherCall("GET", "/v1/demo")).statusCode, 200);
  let r = await call("POST", "/v1/demo/date", { date: "2027-03-01" });
  assert.equal(r.statusCode, 200);
  assert.equal(r.json().state.date, "2027-03-01");
  assert.notEqual(
    (await otherCall("GET", "/v1/demo")).json().state.date,
    "2027-03-01",
  );
  assert.equal((await call("POST", "/v1/demo/reset", {})).statusCode, 400);
  assert.equal(
    (await call("POST", "/v1/demo/reset", { confirm: "RESTAURAR" })).statusCode,
    200,
  );
  assert.equal(
    (await pool.query("SELECT name FROM people WHERE id=$1", [p.id])).rows[0]
      .name,
    "Ana Demo",
  );
  assert.equal((await call("GET", "/v1/presentation-history")).statusCode, 200);
  assert.equal(
    (await viewer("GET", "/v1/presentation-history")).statusCode,
    403,
  );
  assert.equal(
    (await call("GET", "/v1/presentation-history?before=99999999999999999999"))
      .statusCode,
    400,
  );
});
