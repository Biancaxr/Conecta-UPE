import { createHash, randomBytes, randomUUID } from "node:crypto";
import { pool } from "@crm/database";
import { mailConfig, queueMail, validEmail } from "@crm/database/mail";
import { authorize } from "../auth/session.js";
import { transaction, writeAudit } from "../audit.js";
import { badRequest, notFound, HttpError } from "../http-error.js";
import {
  defaultUnit,
  requireUnit,
  ownerFor,
  text,
  validId,
} from "../institution/access.js";
const hash = (v) => createHash("sha256").update(v).digest("hex");
const noCache = (_q, reply, done) => {
  reply.header("Cache-Control", "no-store");
  reply.header("Referrer-Policy", "no-referrer");
  done();
};
const readers = authorize("admin", "manager", "viewer"),
  editors = authorize("admin", "manager"),
  admins = authorize("admin");
export async function settings(db = pool) {
  const {
    rows: [row],
  } = await db.query("SELECT value FROM settings WHERE key='central_public'");
  const value = row?.value || {};
  return {
    email: value.email || process.env.CENTRAL_EMAIL || "",
    baseUrl: value.baseUrl || process.env.PUBLIC_BASE_URL || "",
    unitIds: value.unitIds?.length ? value.unitIds : [defaultUnit],
  };
}
function publicBase(value) {
  if (!value) return "";
  try {
    const u = new URL(value);
    if (
      u.username ||
      u.password ||
      u.search ||
      u.hash ||
      !(
        u.protocol === "https:" ||
        (u.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(u.hostname))
      )
    )
      throw new Error();
    return u.href.replace(/\/$/, "");
  } catch {
    throw badRequest(
      "Informe uma URL HTTPS estável (ou localhost para prévia local).",
    );
  }
}
export async function limit(request, scope) {
  const key = hash(
    `${process.env.AUTH_RATE_LIMIT_PEPPER || "local"}:${scope}:${request.ip}`,
  );
  const {
    rows: [r],
  } = await pool.query(
    `INSERT INTO public_request_limits(key,expires_at) VALUES($1,now()+interval '1 hour')
 ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN public_request_limits.expires_at<now() THEN 1 ELSE public_request_limits.attempts+1 END,
 expires_at=CASE WHEN public_request_limits.expires_at<now() THEN now()+interval '1 hour' ELSE public_request_limits.expires_at END RETURNING attempts`,
    [key],
  );
  if (r.attempts > (scope === "submit" ? 8 : 90))
    throw new HttpError(
      429,
      "rate_limit",
      "Muitas tentativas. Aguarde antes de tentar novamente.",
    );
  // Limita a retenção dos identificadores de controle de spam.
  await pool.query(
    "DELETE FROM public_request_limits WHERE expires_at<now()-interval '1 day'",
  );
}
export async function registerCentralRoutes(app) {
  app.addHook("onRoute", (route) => {
    if (route.url?.startsWith("/public/"))
      route.onRequest = [
        ...(Array.isArray(route.onRequest)
          ? route.onRequest
          : route.onRequest
            ? [route.onRequest]
            : []),
        noCache,
      ];
  });
  app.get("/public/central", async () => {
    const c = await settings();
    const { rows: units } = await pool.query(
      "SELECT id,name FROM institution_units WHERE id=ANY($1::uuid[]) ORDER BY name",
      [c.unitIds],
    );
    const { rows: categories } = await pool.query(
      "SELECT id,name FROM central_categories WHERE active ORDER BY name",
    );
    const { rows: courses } = await pool.query(
      "SELECT unit_id,name FROM academic_courses WHERE unit_id=ANY($1::uuid[]) ORDER BY name",
      [c.unitIds],
    );
    return {
      ...c,
      units,
      categories,
      courses,
      testMode: mailConfig().mode === "test",
      inboundIntegrated: false,
    };
  });
  app.post("/public/central", async (request, reply) => {
    await limit(request, "submit");
    const b = request.body || {};
    if (b.website)
      throw badRequest("Não foi possível registrar a solicitação.");
    validId(b.requestId, "Identificador da solicitação");
    const name = text(b.name, 100),
      email = text(b.email, 254).toLowerCase(),
      message = text(b.message, 4000),
      category = text(b.category, 100),
      course = text(b.course || "", 100, false);
    if (!validEmail(email))
      throw badRequest("Informe um e-mail válido para resposta.");
    const c = await settings();
    const unitId = b.unitId || defaultUnit;
    if (mailConfig().external && !c.baseUrl.startsWith("https://"))
      throw new HttpError(
        503,
        "not_configured",
        "A URL pública HTTPS da Central ainda precisa ser configurada pela equipe.",
      );
    if (!c.unitIds.includes(unitId))
      throw badRequest("Escolha uma unidade disponível na Central.");
    const { rowCount } = await pool.query(
      "SELECT 1 FROM central_categories WHERE name=$1 AND active",
      [category],
    );
    if (!rowCount) throw badRequest("Escolha uma categoria disponível.");
    const requestHash = hash(
      JSON.stringify({ name, email, message, category, course, unitId }),
    );
    const result = await transaction(pool, async (db) => {
      // Serializa reenvios da mesma solicitação sem gerar protocolos duplicados.
      await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
        b.requestId,
      ]);
      const {
        rows: [old],
      } = await db.query("SELECT * FROM tickets WHERE public_request_id=$1", [
        b.requestId,
      ]);
      if (old) {
        if (old.request_hash !== requestHash)
          throw badRequest(
            "Identificador já utilizado. Reinicie o formulário.",
          );
        return { ticket: old };
      }
      const token = randomBytes(32).toString("base64url");
      const protocol =
        "UPE-" +
        new Date().getUTCFullYear() +
        "-" +
        randomBytes(7).toString("hex").toUpperCase();
      const {
        rows: [ticket],
      } = await db.query(
        `INSERT INTO tickets(title,requester,category,message,reply_email,unit_id,course,protocol,access_hash,public_request_id,request_hash)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id,protocol`,
        [
          message.slice(0, 100),
          name,
          category,
          message,
          email,
          unitId,
          course,
          protocol,
          hash(token),
          b.requestId,
          requestHash,
        ],
      );
      const tracking = `${c.baseUrl}/central/acompanhar#${token}`;
      await queueMail(db, {
        key: `receipt:${ticket.id}`,
        ticketId: ticket.id,
        unitId,
        destination: email,
        subject: `Protocolo ${protocol} · Central UPE`,
        body: `Olá, ${name}.\nRecebemos sua dúvida. Protocolo: ${protocol}.\nAcompanhe por este link privado (não compartilhe):\n${tracking}\n\nSua mensagem:\n${message}`,
      });
      await db.query(
        "INSERT INTO ticket_messages(ticket_id,body,author) VALUES($1,$2,'Estudante')",
        [ticket.id, message],
      );
      return { ticket, tracking };
    });
    let testLink = result.tracking;
    if (mailConfig().mode === "test" && !testLink) {
      const {
        rows: [m],
      } = await pool.query("SELECT body FROM mail_queue WHERE dedupe_key=$1", [
        `receipt:${result.ticket.id}`,
      ]);
      testLink = m?.body.match(
        /(?:https?:\/\/[^\s]+)?\/central\/acompanhar#[A-Za-z0-9_-]+/,
      )?.[0];
    }
    reply.code(201);
    return {
      protocol: result.ticket.protocol,
      testMode: mailConfig().mode === "test",
      ...(mailConfig().mode === "test" ? { testLink } : {}),
      message:
        "Solicitação registrada. O link privado foi colocado na fila de e-mail.",
    };
  });
  app.post("/public/central/access", async (request) => {
    await limit(request, "access");
    const token = request.body?.token;
    if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token))
      throw notFound("Link privado inválido ou indisponível.");
    const {
      rows: [ticket],
    } = await pool.query(
      "SELECT id,protocol,status,category,created_at FROM tickets WHERE access_hash=$1",
      [hash(token)],
    );
    if (!ticket) throw notFound("Link privado inválido ou indisponível.");
    const { rows: messages } = await pool.query(
      "SELECT body,author,created_at FROM ticket_messages WHERE ticket_id=$1 ORDER BY created_at,id",
      [ticket.id],
    );
    return {
      protocol: ticket.protocol,
      status: ticket.status,
      category: ticket.category,
      createdAt: ticket.created_at,
      messages,
    };
  });
  app.get("/v1/central/settings", { preHandler: admins }, async () => ({
    ...(await settings()),
    mail: mailConfig(),
    inboundIntegrated: false,
  }));
  app.put("/v1/central/settings", { preHandler: admins }, async (request) => {
    const b = request.body || {};
    const email = text(b.email || "", 254, false);
    if (email && !validEmail(email))
      throw badRequest("E-mail institucional inválido.");
    if (
      !Array.isArray(b.unitIds) ||
      !b.unitIds.length ||
      b.unitIds.length > 100
    )
      throw badRequest("Escolha as unidades publicadas.");
    for (const id of b.unitIds) await requireUnit(request, id);
    const value = {
      email,
      baseUrl: publicBase(b.baseUrl || ""),
      unitIds: [...new Set(b.unitIds)],
    };
    await transaction(pool, async (db) => {
      await db.query(
        "INSERT INTO settings(key,value,updated_by) VALUES('central_public',$1,$2) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_by=EXCLUDED.updated_by,updated_at=now()",
        [value, request.user.id],
      );
      await writeAudit(db, request, {
        action: "central.settings_updated",
        entityType: "settings",
      });
    });
    return value;
  });
  app.get("/v1/central/categories", { preHandler: readers }, async () => ({
    items: (await pool.query("SELECT * FROM central_categories ORDER BY name"))
      .rows,
  }));
  app.post(
    "/v1/central/categories",
    { preHandler: admins },
    async (request, reply) => {
      const name = text(request.body?.name, 100);
      const {
        rows: [row],
      } = await pool.query(
        "INSERT INTO central_categories(name) VALUES($1) ON CONFLICT(name) DO UPDATE SET active=true RETURNING *",
        [name],
      );
      reply.code(201);
      return row;
    },
  );
  app.put(
    "/v1/central/categories/:id",
    { preHandler: admins },
    async (request) => {
      validId(request.params.id);
      const {
        rows: [row],
      } = await pool.query(
        "UPDATE central_categories SET name=$2,active=$3 WHERE id=$1 RETURNING *",
        [
          request.params.id,
          text(request.body?.name, 100),
          request.body?.active === true,
        ],
      );
      if (!row) throw notFound("Categoria não encontrada.");
      return row;
    },
  );
  app.get("/v1/central/tickets", { preHandler: readers }, async (request) => {
    const c = await requireUnit(request, request.query.unitId);
    const { rows } = await pool.query(
      `SELECT t.*,u.name AS owner FROM tickets t LEFT JOIN users u ON u.id=t.assigned_to WHERE t.unit_id=$1 AND t.protocol IS NOT NULL
  AND ($2='' OR t.status=$2) AND ($3='' OR t.category=$3)
  AND ($4='' OR t.topic_id::text=$4)
  AND ($5::int IS NULL OR t.created_at>=now()-$5*interval '1 day') ORDER BY t.created_at DESC LIMIT 500`,
      [
        c,
        String(request.query.status || ""),
        String(request.query.category || ""),
        String(request.query.topicId || ""),
        ['7','30','90'].includes(String(request.query.days)) ? Number(request.query.days) : null,
      ],
    );
    return {
      items: rows.map(
        ({ access_hash, request_hash, public_request_id, ...t }) => t,
      ),
      mail: mailConfig(),
      inboundIntegrated: false,
    };
  });
  app.get(
    "/v1/central/tickets/:id",
    { preHandler: readers },
    async (request) => {
      validId(request.params.id);
      const {
        rows: [t],
      } = await pool.query(
        "SELECT * FROM tickets WHERE id=$1 AND protocol IS NOT NULL",
        [request.params.id],
      );
      if (!t) throw notFound("Atendimento não encontrado.");
      await requireUnit(request, t.unit_id);
      const { rows: messages } = await pool.query(
        "SELECT * FROM ticket_messages WHERE ticket_id=$1 ORDER BY created_at,id",
        [t.id],
      );
      const { rows: deliveries } = await pool.query(
        "SELECT id,destination,status,attempts,error,created_at FROM mail_queue WHERE ticket_id=$1 ORDER BY created_at DESC",
        [t.id],
      );
      const { access_hash, request_hash, public_request_id, ...ticket } = t;
      return { ticket, messages, deliveries };
    },
  );
  app.post(
    "/v1/central/tickets/:id/update",
    { preHandler: editors },
    async (request) =>
      transaction(pool, async (db) => {
        validId(request.params.id);
        const {
          rows: [t],
        } = await db.query(
          "SELECT * FROM tickets WHERE id=$1 AND protocol IS NOT NULL FOR UPDATE",
          [request.params.id],
        );
        if (!t) throw notFound("Atendimento não encontrado.");
        await requireUnit(request, t.unit_id, db);
        const b = request.body || {};
        if (!["open", "in_progress", "resolved"].includes(b.status))
          throw badRequest("Situação inválida.");
        const owner = await ownerFor(db, b.ownerId, t.unit_id);
        const answer = typeof b.answer === "string" ? b.answer.trim() : "";
        if (answer.length > 3000) throw badRequest("Resposta muito longa.");
        if (b.status === "resolved" && !answer && !t.answer)
          throw badRequest("Responda antes de concluir.");
        await db.query(
          "UPDATE tickets SET assigned_to=$2,status=$3,answer=CASE WHEN $4<>'' THEN $4 ELSE answer END,updated_at=now(),resolved_at=CASE WHEN $3='resolved' THEN now() ELSE NULL END WHERE id=$1",
          [t.id, owner.id, b.status, answer],
        );
        if (answer && answer!==t.answer) {
          const {
            rows: [m],
          } = await db.query(
            "INSERT INTO ticket_messages(ticket_id,body,author) VALUES($1,$2,$3) RETURNING id",
            [t.id, answer, request.user.name],
          );
          await queueMail(db, {
            key: `reply:${m.id}`,
            ticketId: t.id,
            unitId: t.unit_id,
            destination: t.reply_email,
            subject: `Resposta ao protocolo ${t.protocol}`,
            body: `Protocolo ${t.protocol}\n\n${answer}`,
          });
        }
        await writeAudit(db, request, {
          action: "central.ticket_updated",
          entityType: "ticket",
          entityId: t.id,
          details: {
            status: b.status,
            ownerId: owner.id,
            answered: Boolean(answer),
          },
        });
        return { ok: true };
      }),
  );
  app.get("/v1/mail/status", { preHandler: readers }, async () => mailConfig());
  app.post(
    "/v1/campaigns/:id/test-email",
    { preHandler: editors },
    async (request) => {
      validId(request.params.id);
      const {
        rows: [c],
      } = await pool.query(
        "SELECT * FROM campaigns WHERE id=$1 AND archived_at IS NULL",
        [request.params.id],
      );
      if (!c) throw notFound("Campanha não encontrada.");
      await requireUnit(request, c.unit_id);
      const destination = request.body?.email;
      if (!validEmail(destination))
        throw badRequest("Informe o endereço de teste.");
      const mailId = await transaction(pool, (db) =>
        queueMail(db, {
          key: `test:${c.id}:${randomUUID()}`,
          unitId: c.unit_id,
          destination,
          subject: "[TESTE] " + c.subject,
          body: c.body.replaceAll("{{primeiro_nome}}", "Pessoa de teste"),
        }),
      );
      return { id: mailId, ...mailConfig() };
    },
  );
  app.get(
    "/v1/campaigns/:id/deliveries",
    { preHandler: readers },
    async (request) => {
      validId(request.params.id);
      const {
        rows: [c],
      } = await pool.query("SELECT unit_id FROM campaigns WHERE id=$1", [
        request.params.id,
      ]);
      if (!c) throw notFound("Campanha não encontrada.");
      await requireUnit(request, c.unit_id);
      const { rows } = await pool.query(
        `SELECT m.id,m.destination,m.status,m.attempts,m.error,m.created_at,r.person_name FROM mail_queue m LEFT JOIN campaign_recipients r ON r.id=m.recipient_id WHERE r.campaign_id=$1 OR m.dedupe_key LIKE 'test:'||$1::text||':%' ORDER BY m.created_at LIMIT 500`,
        [request.params.id],
      );
      return { items: rows, mail: mailConfig() };
    },
  );
  app.post("/v1/mail/:id/retry", { preHandler: editors }, async (request) =>
    transaction(pool, async (db) => {
      validId(request.params.id);
      const {
        rows: [m],
      } = await db.query("SELECT * FROM mail_queue WHERE id=$1 FOR UPDATE", [
        request.params.id,
      ]);
      if (!m) throw notFound("Mensagem não encontrada.");
      await requireUnit(request, m.unit_id, db);
      if (m.status !== "transient")
        throw badRequest(
          "Somente falhas transitórias podem ser reprocessadas.",
        );
      const {
        rows: [j],
      } = await db.query(
        "SELECT * FROM jobs WHERE idempotency_key=$1 FOR UPDATE",
        [`mail.dispatch.${m.id}`],
      );
      if (j && ["pending", "running"].includes(j.status))
        throw badRequest("Já existe uma tentativa pendente ou em execução.");
      await db.query(
        "UPDATE mail_queue SET status='pending',error='' WHERE id=$1",
        [m.id],
      );
      if (!j)
        throw badRequest(
          "Tarefa de envio indisponível. Solicite revisão administrativa.",
        );
      await db.query(
        "UPDATE jobs SET status='pending',run_at=now(),max_attempts=GREATEST(max_attempts,attempts+1),locked_at=NULL,locked_by=NULL,lock_token=NULL WHERE id=$1",
        [j.id],
      );
      await writeAudit(db, request, {
        action: "mail.retried",
        entityType: "mail",
        entityId: m.id,
      });
      return { ok: true };
    }),
  );
  app.get("/v1/mail/:id/events", { preHandler: readers }, async (request) => {
    validId(request.params.id);
    const {
      rows: [m],
    } = await pool.query("SELECT unit_id FROM mail_queue WHERE id=$1", [
      request.params.id,
    ]);
    if (!m) throw notFound("Mensagem não encontrada.");
    await requireUnit(request, m.unit_id);
    return {
      items: (
        await pool.query(
          "SELECT status,detail,created_at FROM mail_events WHERE mail_id=$1 ORDER BY id",
          [request.params.id],
        )
      ).rows,
    };
  });
}
