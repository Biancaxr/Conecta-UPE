import { pool } from "@crm/database";
import { recordInstitutionEvent } from "@crm/database/institution-events";
import { authorize } from "../auth/session.js";
import { transaction, writeAudit } from "../audit.js";
import { badRequest, conflict, HttpError, notFound } from "../http-error.js";
import { validDate } from "../people/rules.js";
import { campaignFilters } from "../campaigns/rules.js";
import {
  canAccess,
  defaultUnit,
  ids,
  ownerFor,
  personExists,
  requireUnit,
  text,
  validId,
} from "./access.js";
import { cleanCriteria, evaluateAudience } from "./eligibility.js";

const readers = authorize("admin", "manager", "viewer"),
  editors = authorize("admin", "manager"),
  admins = authorize("admin");
const visible = `(u.is_default OR $1::boolean OR EXISTS(SELECT 1 FROM unit_access a WHERE a.unit_id=u.id AND a.user_id=$2))`;
const userArgs = (request) => [request.user.role === "admin", request.user.id];
const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
const date = (value) => {
  if (!validDate(value)) throw badRequest("Informe uma data válida.");
  return value;
};
const audit = (db, request, action, entityType, entityId, details = {}) =>
  writeAudit(db, request, { action, entityType, entityId, details });

async function scopedRecord(db, request, table, id) {
  validId(id);
  const {
    rows: [row],
  } = await db.query(`SELECT * FROM ${table} WHERE id=$1`, [id]);
  if (!row) throw notFound("Registro não encontrado.");
  await requireUnit(request, row.unit_id, db);
  return row;
}
async function projectRecord(db, request, id, editing = false) {
  validId(id, "Projeto");
  const {
    rows: [row],
  } = await db.query("SELECT * FROM extension_projects WHERE id=$1", [id]);
  if (!row) throw notFound("Projeto não encontrado.");
  if (editing) {
    await requireUnit(request, row.unit_id, db);
    return row;
  }
  const { rows: units } = await db.query(
    "SELECT unit_id FROM project_units WHERE project_id=$1",
    [id],
  );
  for (const u of [{ unit_id: row.unit_id }, ...units])
    if (await canAccess(db, request.user, u.unit_id)) return row;
  throw new HttpError(403, "forbidden", "Você não tem acesso a este projeto.");
}
async function campaignVisible(db, request, id) {
  validId(id, "Campanha");
  const {
    rows: [c],
  } = await db.query(
    "SELECT id,unit_id FROM campaigns WHERE id=$1 AND archived_at IS NULL",
    [id],
  );
  if (!c) throw notFound("Campanha não encontrada.");
  await requireUnit(request, c.unit_id || defaultUnit, db);
}

export async function registerInstitutionRoutes(app) {
  app.get(
    "/v1/institution/context",
    { preHandler: readers },
    async (request) => {
      const args = userArgs(request);
      const { rows: units } = await pool.query(
        `SELECT u.* FROM institution_units u WHERE ${visible} ORDER BY u.is_default DESC,u.name`,
        args,
      );
      const { rows: courses } = await pool.query(
        `SELECT DISTINCT name FROM (
      SELECT c.name FROM academic_courses c JOIN institution_units u ON u.id=c.unit_id WHERE ${visible}
      UNION SELECT course_or_department FROM people WHERE archived_at IS NULL AND course_or_department<>''
    ) c ORDER BY name`,
        args,
      );
      return {
        units,
        courses: courses.map((c) => c.name),
        directoryScope: "Comunidade institucional compartilhada",
        role: request.user.role,
      };
    },
  );
  app.get(
    "/v1/institution/owners",
    { preHandler: readers },
    async (request) => {
      const unitId = await requireUnit(request, request.query.unitId);
      const { rows } = await pool.query(
        `SELECT id,name,department,role FROM users WHERE status='active' AND role IN ('admin','manager')
      AND (role='admin' OR $1::uuid=$2::uuid OR EXISTS(SELECT 1 FROM unit_access WHERE user_id=users.id AND unit_id=$1)) ORDER BY name`,
        [unitId, defaultUnit],
      );
      return { items: rows };
    },
  );
  app.post(
    "/v1/institution/units",
    { preHandler: admins },
    async (request, reply) => {
      const name = text(request.body?.name, 100);
      const created = await transaction(pool, async (db) => {
        const {
          rows: [row],
        } = await db.query(
          "INSERT INTO institution_units(name) VALUES($1) ON CONFLICT(name) DO NOTHING RETURNING *",
          [name],
        );
        if (!row) throw conflict("Esta unidade já está cadastrada.");
        await db.query(
          "INSERT INTO institution_automation_rules(unit_id,code) VALUES($1,'participation_relationship'),($1,'overdue_followup')",
          [row.id],
        );
        await audit(db, request, "unit.created", "institution_unit", row.id, {
          name,
        });
        return row;
      });
      return reply.code(201).send(created);
    },
  );
  app.post(
    "/v1/institution/units/:id/access",
    { preHandler: admins },
    async (request) => {
      const unitId = await requireUnit(request, request.params.id),
        userId = validId(request.body?.userId, "Usuário");
      if (unitId === defaultUnit)
        throw badRequest(
          "A unidade institucional é compartilhada. Use uma unidade específica para conceder ou revogar acesso.",
        );
      if (typeof request.body?.allowed !== "boolean")
        throw badRequest("Informe a permissão.");
      await transaction(pool, async (db) => {
        const { rows } = await db.query(
          "SELECT 1 FROM users WHERE id=$1 AND status='active'",
          [userId],
        );
        if (!rows.length) throw badRequest("Usuário ativo não encontrado.");
        if (request.body.allowed)
          await db.query(
            "INSERT INTO unit_access(user_id,unit_id) VALUES($1,$2) ON CONFLICT DO NOTHING",
            [userId, unitId],
          );
        else
          await db.query(
            "DELETE FROM unit_access WHERE user_id=$1 AND unit_id=$2",
            [userId, unitId],
          );
        await audit(
          db,
          request,
          "unit.access_changed",
          "institution_unit",
          unitId,
          { userId, allowed: request.body.allowed },
        );
      });
      return { ok: true };
    },
  );
  app.post(
    "/v1/institution/courses",
    { preHandler: editors },
    async (request, reply) => {
      const unitId = await requireUnit(request, request.body?.unitId),
        name = text(request.body?.name, 100);
      const row = await transaction(pool, async (db) => {
        const {
          rows: [row],
        } = await db.query(
          "INSERT INTO academic_courses(unit_id,name) VALUES($1,$2) ON CONFLICT(unit_id,name) DO UPDATE SET name=EXCLUDED.name RETURNING *",
          [unitId, name],
        );
        await audit(db, request, "course.saved", "course", row.id, {
          name,
          unitId,
        });
        return row;
      });
      return reply.code(201).send(row);
    },
  );

  // A ficha principal segue institucional. Só os vínculos/notas novos têm escopo por unidade.
  app.get(
    "/v1/people/:id/workspace",
    { preHandler: readers },
    async (request) => {
      const personId = validId(request.params.id, "Pessoa");
      await personExists(pool, personId);
      const args = [...userArgs(request), personId];
      const { rows: relationships } = await pool.query(
        `SELECT r.*,u.name AS unit_name,p.title AS project_title FROM person_relationships r
      JOIN institution_units u ON u.id=r.unit_id LEFT JOIN extension_projects p ON p.id=r.project_id
      WHERE r.person_id=$3 AND ${visible} ORDER BY r.current DESC,r.created_at DESC`,
        args,
      );
      const { rows: interactions } = await pool.query(
        `SELECT i.*,u.name AS unit_name,a.name AS author_name FROM person_interactions i
      JOIN institution_units u ON u.id=i.unit_id JOIN users a ON a.id=i.author_id
      WHERE i.person_id=$3 AND (${visible} OR EXISTS(
        SELECT 1 FROM handoff_history h JOIN person_handoffs f ON f.id=h.handoff_id JOIN institution_units dest ON dest.id=f.target_unit_id
        WHERE h.interaction_id=i.id AND (dest.is_default OR $1 OR EXISTS(SELECT 1 FROM unit_access x WHERE x.unit_id=dest.id AND x.user_id=$2))))
      ORDER BY i.occurred_at DESC LIMIT 200`,
        args,
      );
      const { rows: handoffs } = await pool.query(
        `SELECT f.*,s.name AS source_name,u.name AS target_name,o.name AS owner_name
      FROM person_handoffs f JOIN institution_units u ON u.id=f.target_unit_id JOIN institution_units s ON s.id=f.source_unit_id JOIN users o ON o.id=f.owner_id
      WHERE f.person_id=$3 AND (${visible} OR s.is_default OR EXISTS(SELECT 1 FROM unit_access x WHERE x.unit_id=s.id AND x.user_id=$2)) ORDER BY f.created_at DESC LIMIT 200`,
        args,
      );
      const { rows: tasks } = await pool.query(
        "SELECT id,title,status,to_char(due_date,'YYYY-MM-DD') AS due,owner_label AS owner FROM tasks WHERE person_id=$1 AND archived_at IS NULL ORDER BY due_date NULLS LAST",
        [personId],
      );
      const handoffIds = handoffs.map((h) => h.id);
      const { rows: updates } = await pool.query(
        "SELECT h.*,u.name AS actor_name FROM handoff_updates h JOIN users u ON u.id=h.actor_id WHERE handoff_id=ANY($1::uuid[]) ORDER BY h.occurred_at",
        [handoffIds],
      );
      return { relationships, interactions, handoffs, updates, tasks };
    },
  );
  app.post(
    "/v1/people/:id/relationships",
    { preHandler: editors },
    async (request, reply) => {
      const personId = validId(request.params.id, "Pessoa"),
        b = request.body || {},
        unitId = await requireUnit(request, b.unitId);
      const type = text(b.type, 100),
        stage = text(b.stage, 100),
        course = text(b.course, 100),
        period = b.period === "" || b.period == null ? null : Number(b.period);
      if (
        !["Discente", "Docente", "Servidor", "Extensão", "Pesquisa"].includes(
          type,
        ) ||
        !["Pré-ingresso", "Vínculo ativo", "Pós-graduação", "Egresso"].includes(
          stage,
        )
      )
        throw badRequest("Vínculo ou etapa inválidos.");
      if (
        period !== null &&
        (!Number.isInteger(period) || period < 1 || period > 20)
      )
        throw badRequest("Período inválido.");
      const start = b.startedOn ? date(b.startedOn) : null,
        end = b.endedOn ? date(b.endedOn) : null;
      if (start && end && end < start)
        throw badRequest("O término não pode ser anterior ao início.");
      const row = await transaction(pool, async (db) => {
        await personExists(db, personId);
        const {
          rows: [r],
        } = await db.query(
          `INSERT INTO person_relationships(person_id,unit_id,type,stage,course,period,started_on,ended_on,current)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
          [
            personId,
            unitId,
            type,
            stage,
            course,
            period,
            start,
            end,
            !end && stage !== "Egresso",
          ],
        );
        await db.query(
          "INSERT INTO academic_courses(unit_id,name) VALUES($1,$2) ON CONFLICT DO NOTHING",
          [unitId, course],
        );
        await audit(db, request, "relationship.created", "person", personId, {
          relationshipId: r.id,
          unitId,
        });
        return r;
      });
      return reply.code(201).send(row);
    },
  );
  app.post(
    "/v1/people/:id/relationships/:relationshipId/close",
    { preHandler: editors },
    async (request) => {
      const personId = validId(request.params.id),
        relationId = validId(request.params.relationshipId),
        endedOn = date(request.body?.endedOn || today());
      return transaction(pool, async (db) => {
        await personExists(db, personId);
        const {
          rows: [r],
        } = await db.query(
          "SELECT * FROM person_relationships WHERE id=$1 AND person_id=$2 FOR UPDATE",
          [relationId, personId],
        );
        if (!r) throw notFound("Vínculo não encontrado.");
        await requireUnit(request, r.unit_id, db);
        if (r.primary_current)
          throw conflict(
            "Atualize o vínculo principal pelo cadastro para preservar as regras atuais.",
          );
        if (r.started_on && endedOn < r.started_on.toISOString().slice(0, 10))
          throw badRequest("Término anterior ao início.");
        await db.query(
          "UPDATE person_relationships SET current=false,ended_on=$2 WHERE id=$1",
          [r.id, endedOn],
        );
        await audit(db, request, "relationship.closed", "person", personId, {
          relationshipId: r.id,
        });
        return { ok: true };
      });
    },
  );
  app.post(
    "/v1/people/:id/interactions",
    { preHandler: editors },
    async (request, reply) => {
      const personId = validId(request.params.id),
        unitId = await requireUnit(request, request.body?.unitId);
      const kind = text(request.body?.kind, 50),
        body = text(request.body?.body, 3000);
      const row = await transaction(pool, async (db) => {
        await personExists(db, personId);
        const {
          rows: [r],
        } = await db.query(
          "INSERT INTO person_interactions(person_id,unit_id,author_id,kind,body) VALUES($1,$2,$3,$4,$5) RETURNING *",
          [personId, unitId, request.user.id, kind, body],
        );
        await audit(db, request, "interaction.created", "person", personId, {
          interactionId: r.id,
          unitId,
        });
        return r;
      });
      return reply.code(201).send(row);
    },
  );
  app.post(
    "/v1/people/:id/handoffs",
    { preHandler: editors },
    async (request, reply) => {
      const personId = validId(request.params.id),
        b = request.body || {},
        source = await requireUnit(request, b.sourceUnitId),
        target = await requireUnit(request, b.targetUnitId);
      const reason = text(b.reason, 2000),
        dueOn = date(b.dueOn),
        history = ids(b.historyIds);
      const row = await transaction(pool, async (db) => {
        await personExists(db, personId);
        await ownerFor(db, b.ownerId, target);
        const { rows: notes } = await db.query(
          "SELECT id FROM person_interactions WHERE id=ANY($1::uuid[]) AND person_id=$2 AND unit_id=$3",
          [history, personId, source],
        );
        if (notes.length !== history.length)
          throw badRequest(
            "Compartilhe somente interações desta pessoa na unidade de origem.",
          );
        const {
          rows: [r],
        } = await db.query(
          `INSERT INTO person_handoffs(person_id,source_unit_id,target_unit_id,owner_id,created_by,reason,due_on)
        VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
          [personId, source, target, b.ownerId, request.user.id, reason, dueOn],
        );
        await db.query(
          "INSERT INTO handoff_history(handoff_id,interaction_id) SELECT $1,unnest($2::uuid[])",
          [r.id, history],
        );
        await db.query(
          "INSERT INTO handoff_updates(handoff_id,actor_id,status,response) VALUES($1,$2,'awaiting','Encaminhamento criado')",
          [r.id, request.user.id],
        );
        await audit(db, request, "handoff.created", "person", personId, {
          handoffId: r.id,
          sourceUnitId: source,
          targetUnitId: target,
          ownerId: b.ownerId,
          dueOn,
          sharedInteractions: history.length,
        });
        return r;
      });
      return reply.code(201).send(row);
    },
  );
  app.post(
    "/v1/institution/handoffs/:id/status",
    { preHandler: editors },
    async (request) => {
      const handoffId = validId(request.params.id),
        status = request.body?.status,
        response = text(request.body?.response, 2000, false);
      if (!["awaiting", "in_progress", "closed"].includes(status))
        throw badRequest("Situação inválida.");
      if (status === "closed" && !response)
        throw badRequest("Registre o retorno antes de concluir.");
      return transaction(pool, async (db) => {
        const {
          rows: [h],
        } = await db.query(
          "SELECT * FROM person_handoffs WHERE id=$1 FOR UPDATE",
          [handoffId],
        );
        if (!h) throw notFound("Encaminhamento não encontrado.");
        await requireUnit(request, h.target_unit_id, db);
        await db.query(
          "UPDATE person_handoffs SET status=$2,response=$3,updated_at=now() WHERE id=$1",
          [h.id, status, response],
        );
        await db.query(
          "INSERT INTO handoff_updates(handoff_id,actor_id,status,response) VALUES($1,$2,$3,$4)",
          [h.id, request.user.id, status, response],
        );
        await audit(
          db,
          request,
          "handoff.status_changed",
          "person",
          h.person_id,
          { handoffId, status },
        );
        return { ok: true };
      });
    },
  );

  // Critérios comuns a oportunidades e segmentos, explicados por pessoa e por vínculo.
  for (const [resource, table] of [
    ["opportunities", "academic_opportunities"],
    ["segments", "audience_segments"],
  ]) {
    app.get(
      `/v1/institution/${resource}`,
      { preHandler: readers },
      async (request) => {
        const unitId = await requireUnit(request, request.query.unitId);
        const { rows } = await pool.query(
          `SELECT r.*,u.name AS unit_name FROM ${table} r JOIN institution_units u ON u.id=r.unit_id WHERE unit_id=$1 ORDER BY r.created_at DESC,r.id LIMIT 2000`,
          [unitId],
        );
        return { items: rows };
      },
    );
    for (const updating of [false, true])
      app.route({
        method: updating ? "PUT" : "POST",
        url: `/v1/institution/${resource}${updating ? "/:id" : ""}`,
        preHandler: editors,
        handler: async (request, reply) => {
          const b = request.body || {},
            unitId = await requireUnit(request, b.unitId),
            criteria = cleanCriteria(b.criteria),
            name = text(resource === "segments" ? b.name : b.title, 150);
          const row = await transaction(pool, async (db) => {
            if (updating) {
              const old = await scopedRecord(
                db,
                request,
                table,
                request.params.id,
              );
              if (old.unit_id !== unitId)
                throw badRequest(
                  "Não altere a unidade de um registro existente.",
                );
            }
            let result;
            if (resource === "opportunities") {
              const kind = b.kind,
                due = date(b.dueOn),
                description = text(b.description, 3000, false);
              if (!["Bolsa", "Monitoria", "Estágio", "Extensão"].includes(kind))
                throw badRequest("Tipo de oportunidade inválido.");
              if (b.ownerId) await ownerFor(db, b.ownerId, unitId);
              result = updating
                ? await db.query(
                    `UPDATE academic_opportunities SET title=$2,kind=$3,due_on=$4,criteria=$5,description=$6,owner_id=$7 WHERE id=$1 RETURNING *`,
                    [
                      request.params.id,
                      name,
                      kind,
                      due,
                      criteria,
                      description,
                      b.ownerId || null,
                    ],
                  )
                : await db.query(
                    `INSERT INTO academic_opportunities(unit_id,title,kind,due_on,criteria,description,owner_id) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
                    [
                      unitId,
                      name,
                      kind,
                      due,
                      criteria,
                      description,
                      b.ownerId || null,
                    ],
                  );
            } else
              result = updating
                ? await db.query(
                    "UPDATE audience_segments SET name=$2,criteria=$3 WHERE id=$1 RETURNING *",
                    [request.params.id, name, criteria],
                  )
                : await db.query(
                    "INSERT INTO audience_segments(unit_id,name,criteria,created_by) VALUES($1,$2,$3,$4) RETURNING *",
                    [unitId, name, criteria, request.user.id],
                  );
            const r = result.rows[0];
            await audit(
              db,
              request,
              `${resource}.${updating ? "updated" : "created"}`,
              resource,
              r.id,
              { unitId },
            );
            return r;
          });
          return reply.code(updating ? 200 : 201).send(row);
        },
      });
    app.get(
      `/v1/institution/${resource}/:id/audience`,
      { preHandler: readers },
      async (request) => {
        const record = await scopedRecord(
          pool,
          request,
          table,
          request.params.id,
        );
        const items = await evaluateAudience(
          pool,
          record.criteria,
          request.user,
        );
        return {
          record,
          items,
          counts: {
            eligible: items.filter((p) => p.status === "eligible").length,
            needsReview: items.filter((p) => p.status === "needs_review")
              .length,
            contactable: items.filter(
              (p) => p.status === "eligible" && p.canContact,
            ).length,
          },
        };
      },
    );
    app.post(
      `/v1/institution/${resource}/:id/campaign`,
      { preHandler: editors },
      async (request, reply) => {
        const campaign = await transaction(pool, async (db) => {
          const record = await scopedRecord(
            db,
            request,
            table,
            request.params.id,
          );
          if (
            resource === "opportunities" &&
            record.due_on.toISOString().slice(0, 10) < today()
          )
            throw conflict("O prazo desta oportunidade já terminou.");
          const audience = await evaluateAudience(
              db,
              record.criteria,
              request.user,
            ),
            selected = ids(request.body?.personIds);
          if (!selected.length)
            throw badRequest("Revise e selecione pelo menos uma pessoa.");
          if (
            selected.some(
              (id) =>
                !audience.some(
                  (p) => p.id === id && p.status === "eligible" && p.canContact,
                ),
            )
          )
            throw badRequest(
              "O público mudou ou contém pessoas sem elegibilidade/consentimento. Confira novamente.",
            );
          const title = record.title || record.name,
            subject = text(request.body?.subject || title, 180),
            body = text(
              request.body?.body ||
                `Olá, {{primeiro_nome}}!\n\n${record.description || title}\n\nEquipe de Relacionamento · UPE`,
              5000,
            );
          const filters = campaignFilters({
            scope: "Todos",
            stage: "Todas",
            course: "Todos",
            period: "",
            recipientIds: selected,
          });
          const {
            rows: [c],
          } = await db.query(
            `INSERT INTO campaigns(title,subject,body,channel,filters,created_by,unit_id,opportunity_id,segment_id)
          VALUES($1,$2,$3,'email',$4,$5,$6,$7,$8) RETURNING id`,
            [
              title.slice(0, 100),
              subject,
              body,
              filters,
              request.user.id,
              record.unit_id,
              resource === "opportunities" ? record.id : null,
              resource === "segments" ? record.id : null,
            ],
          );
          await audit(db, request, "campaign.created", "campaign", c.id, {
            source: resource,
            sourceId: record.id,
            reviewedRecipients: selected.length,
            unitId: record.unit_id,
          });
          return c;
        });
        return reply.code(201).send(campaign);
      },
    );
  }

  app.get(
    "/v1/institution/projects",
    { preHandler: readers },
    async (request) => {
      const unitId = await requireUnit(request, request.query.unitId);
      const { rows } = await pool.query(
        `SELECT p.*,o.name AS owner_name,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('id',u.id,'name',u.name)) FROM project_units x JOIN institution_units u ON u.id=x.unit_id WHERE x.project_id=p.id),'[]') AS units,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('id',o.id,'name',o.name,'city',o.city)) FROM project_partners x JOIN extension_partners o ON o.id=x.partner_id WHERE x.project_id=p.id),'[]') AS partners,
      (SELECT count(*)::int FROM project_participants WHERE project_id=p.id) AS participant_count
      FROM extension_projects p LEFT JOIN users o ON o.id=p.owner_id WHERE p.unit_id=$1 OR EXISTS(SELECT 1 FROM project_units x WHERE x.project_id=p.id AND x.unit_id=$1) ORDER BY p.created_at DESC LIMIT 2000`,
        [unitId],
      );
      return { items: rows };
    },
  );
  app.get(
    "/v1/institution/partners",
    { preHandler: readers },
    async (request) => {
      const unitId = await requireUnit(request, request.query.unitId);
      const { rows } = await pool.query(
        "SELECT * FROM extension_partners WHERE unit_id=$1 ORDER BY name",
        [unitId],
      );
      return { items: rows };
    },
  );
  app.post(
    "/v1/institution/partners",
    { preHandler: editors },
    async (request, reply) => {
      const b = request.body || {},
        unitId = await requireUnit(request, b.unitId),
        name = text(b.name, 150),
        kind = text(b.kind || "Organização parceira", 100),
        city = text(b.city, 100, false);
      const row = await transaction(pool, async (db) => {
        const {
          rows: [r],
        } = await db.query(
          "INSERT INTO extension_partners(unit_id,name,kind,city) VALUES($1,$2,$3,$4) ON CONFLICT(unit_id,name) DO UPDATE SET kind=EXCLUDED.kind,city=EXCLUDED.city RETURNING *",
          [unitId, name, kind, city],
        );
        await audit(db, request, "partner.saved", "partner", r.id, { unitId });
        return r;
      });
      return reply.code(201).send(row);
    },
  );
  app.post(
    "/v1/institution/projects",
    { preHandler: editors },
    async (request, reply) => {
      const b = request.body || {},
        unitId = await requireUnit(request, b.unitId),
        title = text(b.title, 150),
        course = text(b.course, 100, false),
        description = text(b.description, 3000, false),
        unitIds = [...new Set([unitId, ...ids(b.unitIds)])],
        partnerIds = ids(b.partnerIds),
        eventIds = ids(b.eventIds);
      const row = await transaction(pool, async (db) => {
        for (const id of unitIds) await requireUnit(request, id, db);
        if (b.ownerId) await ownerFor(db, b.ownerId, unitId);
        for (const id of partnerIds)
          await scopedRecord(db, request, "extension_partners", id);
        for (const id of eventIds) {
          const { rows } = await db.query(
            "SELECT 1 FROM calendar_events WHERE id=$1 AND archived_at IS NULL",
            [id],
          );
          if (!rows.length) throw badRequest("Evento não encontrado.");
        }
        const {
          rows: [p],
        } = await db.query(
          "INSERT INTO extension_projects(unit_id,title,description,course,owner_id) VALUES($1,$2,$3,$4,$5) RETURNING *",
          [unitId, title, description, course, b.ownerId || null],
        );
        await db.query(
          "INSERT INTO project_units(project_id,unit_id) SELECT $1,unnest($2::uuid[])",
          [p.id, unitIds],
        );
        await db.query(
          "INSERT INTO project_partners(project_id,partner_id) SELECT $1,unnest($2::uuid[])",
          [p.id, partnerIds],
        );
        await db.query(
          "INSERT INTO project_events(project_id,event_id) SELECT $1,unnest($2::uuid[])",
          [p.id, eventIds],
        );
        if (course)
          await db.query(
            "INSERT INTO academic_courses(unit_id,name) VALUES($1,$2) ON CONFLICT DO NOTHING",
            [unitId, course],
          );
        await audit(db, request, "project.created", "extension_project", p.id, {
          unitId,
          unitIds,
        });
        return p;
      });
      return reply.code(201).send(row);
    },
  );
  app.get(
    "/v1/institution/projects/:id",
    { preHandler: readers },
    async (request) => {
      const project = await projectRecord(pool, request, request.params.id);
      const { rows: participants } = await pool.query(
        "SELECT a.*,p.name FROM project_participants a JOIN people p ON p.id=a.person_id WHERE project_id=$1 ORDER BY p.name",
        [project.id],
      );
      const { rows: events } = await pool.query(
        `SELECT e.* FROM project_events x JOIN calendar_events e ON e.id=x.event_id WHERE x.project_id=$1 AND e.archived_at IS NULL ORDER BY e.event_date`,
        [project.id],
      );
      return { ...project, participants, events };
    },
  );
  app.post(
    "/v1/institution/projects/:id/participants",
    { preHandler: editors },
    async (request, reply) => {
      const personId = validId(request.body?.personId),
        status = request.body?.status;
      if (!["invited", "confirmed", "completed"].includes(status))
        throw badRequest("Participação inválida.");
      const row = await transaction(pool, async (db) => {
        const project = await projectRecord(
          db,
          request,
          request.params.id,
          true,
        );
        await personExists(db, personId);
        const {
          rows: [r],
        } = await db.query(
          `INSERT INTO project_participants(project_id,person_id,status) VALUES($1,$2,$3)
        ON CONFLICT(project_id,person_id) DO UPDATE SET status=EXCLUDED.status,updated_at=now() RETURNING *`,
          [project.id, personId, status],
        );
        if (["confirmed", "completed"].includes(status))
          await recordInstitutionEvent(db, {
            unitId: project.unit_id,
            type: "participation.confirmed",
            key: `participation.confirmed.${r.id}`,
            payload: { participantId: r.id, personId, projectId: project.id },
          });
        await audit(
          db,
          request,
          "participation.saved",
          "extension_project",
          project.id,
          { personId, status },
        );
        return r;
      });
      return reply.code(201).send(row);
    },
  );

  app.post(
    "/v1/institution/deadlines",
    { preHandler: editors },
    async (request, reply) => {
      const b = request.body || {},
        unitId = await requireUnit(request, b.unitId),
        title = text(b.title, 150),
        due = date(b.dueOn),
        description = text(b.description, 3000, false);
      if (!["Matrícula", "Edital", "Extensão", "Evento"].includes(b.kind))
        throw badRequest("Categoria de prazo inválida.");
      const row = await transaction(pool, async (db) => {
        if (b.ownerId) await ownerFor(db, b.ownerId, unitId);
        if (b.segmentId)
          await scopedRecord(db, request, "audience_segments", b.segmentId);
        const peopleIds = ids(b.personIds),
          taskIds = ids(b.taskIds),
          campaignIds = ids(b.campaignIds),
          projectIds = ids(b.projectIds);
        for (const id of peopleIds) await personExists(db, id);
        for (const id of taskIds) {
          const { rows } = await db.query(
            "SELECT 1 FROM tasks WHERE id=$1 AND archived_at IS NULL",
            [id],
          );
          if (!rows.length) throw badRequest("Processo não encontrado.");
        }
        for (const id of campaignIds) await campaignVisible(db, request, id);
        for (const id of projectIds) await projectRecord(db, request, id);
        const {
          rows: [r],
        } = await db.query(
          `INSERT INTO radar_deadlines(unit_id,title,kind,due_on,description,owner_id,segment_id) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
          [
            unitId,
            title,
            b.kind,
            due,
            description,
            b.ownerId || null,
            b.segmentId || null,
          ],
        );
        for (const [table, column, list] of [
          ["deadline_people", "person_id", peopleIds],
          ["deadline_tasks", "task_id", taskIds],
          ["deadline_campaigns", "campaign_id", campaignIds],
          ["deadline_projects", "project_id", projectIds],
        ])
          await db.query(
            `INSERT INTO ${table}(deadline_id,${column}) SELECT $1,unnest($2::uuid[])`,
            [r.id, list],
          );
        await audit(db, request, "deadline.created", "radar_deadline", r.id, {
          unitId,
        });
        return r;
      });
      return reply.code(201).send(row);
    },
  );
  app.get(
    "/v1/institution/deadlines/:id",
    { preHandler: readers },
    async (request) => {
      const record = await scopedRecord(
        pool,
        request,
        "radar_deadlines",
        request.params.id,
      );
      const { rows: people } = await pool.query(
        "SELECT p.id,p.name,p.personal_email,p.communication_consent FROM deadline_people x JOIN people p ON p.id=x.person_id WHERE deadline_id=$1 AND p.archived_at IS NULL",
        [record.id],
      );
      if (record.segment_id) {
        const segment = await scopedRecord(
          pool,
          request,
          "audience_segments",
          record.segment_id,
        );
        const audience = await evaluateAudience(
          pool,
          segment.criteria,
          request.user,
        );
        for (const p of audience.filter((p) => p.status === "eligible"))
          if (!people.some((v) => v.id === p.id))
            people.push({
              id: p.id,
              name: p.name,
              communication_consent: p.consent,
              personal_email: p.destination,
            });
      }
      const { rows: tasks } = await pool.query(
        "SELECT t.* FROM deadline_tasks x JOIN tasks t ON t.id=x.task_id WHERE deadline_id=$1 AND archived_at IS NULL",
        [record.id],
      );
      const { rows: campaigns } = await pool.query(
        "SELECT c.id,c.title,c.status,c.unit_id FROM deadline_campaigns x JOIN campaigns c ON c.id=x.campaign_id WHERE deadline_id=$1 AND archived_at IS NULL",
        [record.id],
      );
      const safeCampaigns = [];
      for (const c of campaigns)
        if (await canAccess(pool, request.user, c.unit_id || defaultUnit))
          safeCampaigns.push(c);
      const { rows: projects } = await pool.query(
        "SELECT p.id,p.title FROM deadline_projects x JOIN extension_projects p ON p.id=x.project_id WHERE deadline_id=$1",
        [record.id],
      );
      const safeProjects = [];
      for (const p of projects) {
        try {
          await projectRecord(pool, request, p.id);
          safeProjects.push(p);
        } catch (error) {
          if (error.statusCode !== 403) throw error;
        }
      }
      const {
        rows: [owner],
      } = await pool.query("SELECT name FROM users WHERE id=$1", [
        record.owner_id,
      ]);
      return {
        record,
        owner: owner?.name || "Sem responsável",
        people,
        tasks,
        campaigns: safeCampaigns,
        projects: safeProjects,
        pendingCount: tasks.filter(
          (t) => !["completed", "cancelled"].includes(t.status),
        ).length,
      };
    },
  );

  app.get("/v1/institution/radar", { preHandler: readers }, async (request) => {
    const unitId = await requireUnit(request, request.query.unitId),
      start = date(request.query.start || today()),
      end = date(request.query.end || today());
    if (end < start || (new Date(end) - new Date(start)) / 86400000 > 92)
      throw badRequest("Selecione um intervalo de até 92 dias.");
    const items = [];
    const push = (rows, kind, map) => {
      for (const r of rows) items.push({ id: r.id, kind, ...map(r) });
    };
    const { rows: deadlines } = await pool.query(
      `SELECT d.*,u.name AS owner FROM radar_deadlines d LEFT JOIN users u ON u.id=d.owner_id WHERE unit_id=$1 AND due_on BETWEEN $2 AND $3 ORDER BY due_on`,
      [unitId, start, end],
    );
    push(deadlines, "deadline", (r) => ({
      title: r.title,
      category: r.kind,
      date: r.due_on.toISOString().slice(0, 10),
      owner: r.owner || "Sem responsável",
      href: `/radar?prazo=${r.id}`,
      personId: null,
    }));
    const { rows: opportunities } = await pool.query(
      `SELECT o.*,u.name AS owner FROM academic_opportunities o LEFT JOIN users u ON u.id=o.owner_id WHERE unit_id=$1 AND due_on BETWEEN $2 AND $3`,
      [unitId, start, end],
    );
    push(opportunities, "opportunity", (r) => ({
      title: r.title,
      category: r.kind,
      date: r.due_on.toISOString().slice(0, 10),
      owner: r.owner || "Sem responsável",
      href: `/oportunidades?oportunidade=${r.id}`,
      personId: null,
    }));
    const { rows: handoffs } = await pool.query(
      `SELECT h.*,u.name AS owner,p.name AS person_name FROM person_handoffs h JOIN users u ON u.id=h.owner_id JOIN people p ON p.id=h.person_id
      WHERE (target_unit_id=$1 OR source_unit_id=$1) AND h.status<>'closed' ORDER BY due_on LIMIT 2000`,
      [unitId],
    );
    push(
      handoffs.filter(
        (h) =>
          h.due_on.toISOString().slice(0, 10) >= start &&
          h.due_on.toISOString().slice(0, 10) <= end,
      ),
      "handoff",
      (r) => ({
        title: `Retorno · ${r.person_name}`,
        category: "Atendimento",
        date: r.due_on.toISOString().slice(0, 10),
        owner: r.owner,
        href: `/comunidade?pessoa=${r.person_id}`,
        personId: r.person_id,
      }),
    );
    const { rows: campaigns } = await pool.query(
      `SELECT c.id,c.title,c.scheduled_at,(SELECT name FROM users WHERE id=COALESCE(c.approved_by,c.created_by)) AS owner FROM campaigns c WHERE COALESCE(unit_id,$4::uuid)=$1 AND archived_at IS NULL AND status='scheduled'
      AND (scheduled_at AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN $2 AND $3`,
      [unitId, start, end, defaultUnit],
    );
    push(campaigns, "campaign", (r) => ({
      title: r.title,
      category: "Campanha",
      date: new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Sao_Paulo",
      }).format(r.scheduled_at),
      owner: r.owner || "Sem responsável registrado",
      href: `/campanhas?campanha=${r.id}`,
      personId: null,
    }));
    let openTasks = [],
      events = [],
      ticketsCount = 0;
    if (unitId === defaultUnit) {
      openTasks = (
        await pool.query(
          "SELECT id,title,person_id,owner_label AS owner,to_char(due_date,'YYYY-MM-DD') AS due FROM tasks WHERE archived_at IS NULL AND status IN ('todo','in_progress') ORDER BY due_date NULLS LAST LIMIT 5000",
        )
      ).rows;
      push(
        openTasks.filter((t) => t.due && t.due >= start && t.due <= end),
        "task",
        (r) => ({
          title: r.title,
          category: "Processo",
          date: r.due,
          owner: r.owner,
          href: `/processos?processo=${r.id}`,
          personId: r.person_id,
        }),
      );
      events = (
        await pool.query(
          "SELECT id,title,event_date,owner_label AS owner,person_id FROM calendar_events WHERE archived_at IS NULL AND event_date BETWEEN $1 AND $2",
          [start, end],
        )
      ).rows;
      push(events, "event", (r) => ({
        title: r.title,
        category: "Evento",
        date: r.event_date.toISOString().slice(0, 10),
        owner: r.owner,
        href: `/calendario?mes=${r.event_date.toISOString().slice(0, 7)}&dia=${r.event_date.toISOString().slice(0, 10)}`,
        personId: r.person_id,
      }));
      ticketsCount = (
        await pool.query(
          "SELECT count(*)::int AS n FROM tickets WHERE status IN ('open','in_progress')",
        )
      ).rows[0].n;
    }
    const overdue = openTasks.filter((t) => t.due && t.due < today());
    const {
      rows: [people],
    } = await pool.query(
      "SELECT count(*)::int AS total,count(*) FILTER(WHERE personal_email IS NULL)::int AS missing_personal FROM people WHERE archived_at IS NULL",
    );
    const pending = [
      ...overdue.map((t) => ({
        id: t.id,
        title: t.title,
        date: t.due,
        owner: t.owner,
        personId: t.person_id,
        href: `/processos?processo=${t.id}`,
        kind: "task",
      })),
      ...handoffs.map((h) => ({
        id: h.id,
        title: `Retorno · ${h.person_name}`,
        date: h.due_on.toISOString().slice(0, 10),
        owner: h.owner,
        personId: h.person_id,
        href: `/comunidade?pessoa=${h.person_id}`,
        kind: "handoff",
      })),
    ];
    items.sort(
      (a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title),
    );
    return {
      items,
      pending,
      counts: {
        people: people.total,
        missingPersonal: people.missing_personal,
        openTasks: openTasks.length,
        overdue: overdue.length,
        openTickets: ticketsCount,
        scheduledCampaigns: campaigns.length,
        pendingHandoffs: handoffs.length,
      },
      directoryScope: "institutional",
    };
  });

  app.get(
    "/v1/institution/automations",
    { preHandler: readers },
    async (request) => {
      const unitId = await requireUnit(request, request.query.unitId);
      const { rows: rules } = await pool.query(
        "SELECT * FROM institution_automation_rules WHERE unit_id=$1 ORDER BY code",
        [unitId],
      );
      const { rows: runs } = await pool.query(
        `SELECT r.*,e.type,e.source_key,e.payload FROM institution_automation_runs r JOIN crm_events e ON e.id=r.event_id WHERE e.unit_id=$1 ORDER BY r.created_at DESC LIMIT 100`,
        [unitId],
      );
      return { rules, runs };
    },
  );
  app.post(
    "/v1/institution/automations/:code",
    { preHandler: admins },
    async (request) => {
      const unitId = await requireUnit(request, request.body?.unitId),
        code = request.params.code;
      if (
        !["participation_relationship", "overdue_followup"].includes(code) ||
        typeof request.body?.enabled !== "boolean"
      )
        throw badRequest("Regra inválida.");
      await transaction(pool, async (db) => {
        await db.query(
          "UPDATE institution_automation_rules SET enabled=$3 WHERE unit_id=$1 AND code=$2",
          [unitId, code, request.body.enabled],
        );
        await db.query(
          `INSERT INTO jobs(type,payload,idempotency_key) VALUES('institution.scan','{}',$1) ON CONFLICT DO NOTHING`,
          [`institution.scan.rule.${unitId}.${code}.${request.id}`],
        );
        await audit(
          db,
          request,
          "automation.configured",
          "institution_unit",
          unitId,
          { code, enabled: request.body.enabled },
        );
      });
      return { ok: true };
    },
  );
  app.get(
    "/v1/institution/search",
    { preHandler: readers },
    async (request) => {
      const q = text(request.query.q, 100);
      if (q.length < 2) return { items: [] };
      const args = [...userArgs(request), `%${q}%`];
      const { rows } = await pool.query(
        `SELECT * FROM (
      SELECT p.id,p.name AS title,'Pessoa' AS kind,'/comunidade?pessoa='||p.id::text AS href FROM people p WHERE archived_at IS NULL AND conecta_normalize(name||' '||COALESCE(institutional_email,'')||' '||COALESCE(personal_email,'')) LIKE conecta_normalize($3)
      UNION ALL SELECT p.id,p.title,'Projeto','/extensao?projeto='||p.id::text||'&unidade='||p.unit_id::text FROM extension_projects p JOIN institution_units u ON u.id=p.unit_id WHERE (${visible} OR EXISTS(SELECT 1 FROM project_units pu JOIN institution_units shared ON shared.id=pu.unit_id WHERE pu.project_id=p.id AND (shared.is_default OR EXISTS(SELECT 1 FROM unit_access a WHERE a.unit_id=shared.id AND a.user_id=$2)))) AND conecta_normalize(title||' '||p.course) LIKE conecta_normalize($3)
      UNION ALL SELECT c.id,c.name,'Curso','/extensao?curso='||c.id::text||'&unidade='||c.unit_id::text FROM academic_courses c JOIN institution_units u ON u.id=c.unit_id WHERE ${visible} AND conecta_normalize(c.name) LIKE conecta_normalize($3)
      UNION ALL SELECT e.id,e.title,'Evento','/calendario?mes='||to_char(event_date,'YYYY-MM')||'&dia='||to_char(event_date,'YYYY-MM-DD') FROM calendar_events e WHERE archived_at IS NULL AND conecta_normalize(title) LIKE conecta_normalize($3)
      UNION ALL SELECT c.id,c.title,'Campanha','/campanhas?campanha='||c.id::text FROM campaigns c JOIN institution_units u ON u.id=COALESCE(c.unit_id,'${defaultUnit}'::uuid) WHERE archived_at IS NULL AND ${visible} AND conecta_normalize(title) LIKE conecta_normalize($3)
      UNION ALL SELECT o.id,o.title,'Oportunidade','/oportunidades?oportunidade='||o.id::text||'&unidade='||o.unit_id::text FROM academic_opportunities o JOIN institution_units u ON u.id=o.unit_id WHERE ${visible} AND conecta_normalize(title) LIKE conecta_normalize($3)
      UNION ALL SELECT t.id,t.title,'Processo','/processos?processo='||t.id::text FROM tasks t WHERE archived_at IS NULL AND conecta_normalize(title) LIKE conecta_normalize($3)
    ) found ORDER BY title,kind LIMIT 30`,
        args,
      );
      return {
        items: rows.map((r) =>
          r.kind === "Curso"
            ? {
                ...r,
                href: `/extensao?busca=${encodeURIComponent(r.title)}${r.href.includes("&unidade=") ? "&unidade=" + r.href.split("&unidade=")[1] : ""}`,
              }
            : r,
        ),
      };
    },
  );
}
