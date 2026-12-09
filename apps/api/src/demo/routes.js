import { pool } from "@crm/database";
import { authorize } from "../auth/session.js";
import { transaction, writeAudit } from "../audit.js";
import { badRequest } from "../http-error.js";
import { initialScenario, act, view } from "./scenario.js";

async function fresh(db) {
  const { rows: people } = await db.query(
    `SELECT id,name,relationship_type,journey_stage,course_or_department,academic_period,institutional_email,personal_email,birth_date::text,joined_at::text,communication_consent FROM people WHERE id::text LIKE 'de000000-%' AND archived_at IS NULL ORDER BY id LIMIT 100`,
  );
  const { rows: tasks } = await db.query(
    `SELECT id,title,status,owner_label,due_date::text FROM tasks WHERE id::text LIKE 'de000000-%' ORDER BY id LIMIT 100`,
  );
  return initialScenario(people, tasks);
}
export async function registerDemoRoutes(app) {
  const editors = authorize("admin", "manager");
  app.get("/v1/demo", { preHandler: editors }, async (request) =>
    transaction(pool, async (db) => {
      await db.query(
        "INSERT INTO presentation_scenarios(user_id,state) VALUES($1,$2) ON CONFLICT DO NOTHING",
        [request.user.id, JSON.stringify(await fresh(db))],
      );
      const {
        rows: [row],
      } = await db.query(
        "SELECT state FROM presentation_scenarios WHERE user_id=$1",
        [request.user.id],
      );
      return { simulated: true, state: view(row.state) };
    }),
  );
  app.post("/v1/demo/:action", { preHandler: editors }, async (request) =>
    transaction(pool, async (db) => {
      const {
        rows: [row],
      } = await db.query(
        "SELECT state FROM presentation_scenarios WHERE user_id=$1 FOR UPDATE",
        [request.user.id],
      );
      if (!row) throw badRequest("Abra primeiro a demonstração.");
      let state;
      if (request.params.action === "reset") {
        if (request.body?.confirm !== "RESTAURAR")
          throw badRequest("Confirme a restauração.");
        state = await fresh(db);
        await writeAudit(db, request, {
          action: "presentation.reset",
          entityType: "presentation",
          entityId: request.user.id,
        });
      } else
        state = act(
          row.state,
          request.params.action,
          request.body || {},
          request.user,
        );
      await db.query(
        "UPDATE presentation_scenarios SET state=$2,updated_at=now() WHERE user_id=$1",
        [request.user.id, JSON.stringify(state)],
      );
      return { simulated: true, state: view(state) };
    }),
  );
  app.get(
    "/v1/presentation-history",
    { preHandler: authorize("admin") },
    async (request) => {
      const before = String(request.query.before || "9223372036854775807");
      if (!/^\d{1,19}$/.test(before) || BigInt(before) > 9223372036854775807n)
        throw badRequest("Paginação inválida.");
      const q =
        typeof request.query.q === "string"
          ? request.query.q.slice(0, 160)
          : "";
      const entity =
        typeof request.query.entity === "string" ? request.query.entity : "";
      const { rows } = await pool.query(
        `SELECT id::text,occurred_at,actor_label,action,entity_type,entity_id,details FROM audit_log WHERE id<$1::bigint AND ($2='' OR action ILIKE '%'||$2||'%' OR actor_label ILIKE '%'||$2||'%') AND ($3='' OR entity_id=$3) ORDER BY id DESC LIMIT 100`,
        [before, q, entity],
      );
      return { items: rows, next: rows.length === 100 ? rows.at(-1).id : null };
    },
  );
}
