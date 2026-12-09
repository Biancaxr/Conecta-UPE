import { createHash, randomBytes } from "node:crypto";
import { pool } from "@crm/database";
import { queueMail, mailConfig, validEmail } from "@crm/database/mail";
import { authorize } from "../auth/session.js";
import { transaction, writeAudit } from "../audit.js";
import { badRequest, notFound, conflict, HttpError } from "../http-error.js";
import { requireUnit, validId, text } from "../institution/access.js";
import { settings, limit } from "./routes.js";
import { recipients } from "../campaigns/rules.js";
const readers = authorize("admin", "manager", "viewer"),
  editors = authorize("admin", "manager");
const hash = (v) => createHash("sha256").update(v).digest("hex");
const rows = async (sql, args = []) => (await pool.query(sql, args)).rows;
const one = async (db, table, id) => {
  validId(id);
  const {
    rows: [r],
  } = await db.query(`SELECT * FROM ${table} WHERE id=$1`, [id]);
  if (!r) throw notFound("Registro não encontrado.");
  return r;
};
function date(v) {
  if (
    typeof v !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T/.test(v) ||
    !Number.isFinite(Date.parse(v))
  )
    throw badRequest("Informe data e horário válidos.");
  return new Date(v);
}
function official(v) {
  const value = text(v ?? "", 1000, false);
  if (value) {
    try {
      const u = new URL(value);
      if (u.protocol !== "https:" || u.username || u.password) throw 0;
    } catch {
      throw badRequest("Link oficial deve usar HTTPS.");
    }
  }
  return value;
}
function reviewed(b) {
  if (b.status === "published" && b.reviewed !== true)
    throw badRequest(
      "Revise o texto e confirme a remoção de dados pessoais antes de publicar.",
    );
}
async function audit(db, request, action, id) {
  await writeAudit(db, request, {
    action: "portal." + action,
    entityType: "portal",
    entityId: id,
  });
}
async function publishedUnits(db = pool) {
  return (await settings(db)).unitIds;
}
function daysQuery(q) {
  const days = Number(q.days ?? 30);
  if (![7, 30, 90].includes(days))
    throw badRequest("Escolha 7, 30 ou 90 dias.");
  return days;
}
async function bookingView(db, token) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token))
    throw notFound("Link de reserva inválido.");
  const {
    rows: [b],
  } = await db.query(
    `SELECT b.*,s.service,s.starts_at,s.ends_at,s.unit_id FROM service_bookings b JOIN service_slots s ON s.id=b.slot_id WHERE b.access_hash=$1`,
    [hash(token)],
  );
  if (!b) throw notFound("Reserva não encontrada.");
  return b;
}

export async function registerPortalRoutes(app) {
  app.get(
    "/v1/central/thermometer",
    { preHandler: readers },
    async (request) => {
      const unit = await requireUnit(request, request.query.unitId),
        days = daysQuery(request.query);
      const items = await rows(
        `SELECT COALESCE(t.topic_id::text,'category:'||t.category) AS key,
   COALESCE(tp.name,t.category) AS subject,t.topic_id,t.category,
   count(*) FILTER(WHERE t.created_at>=now()-$2*interval '1 day')::int AS volume,
   count(*) FILTER(WHERE t.created_at<now()-$2*interval '1 day')::int AS previous
   FROM tickets t LEFT JOIN central_topics tp ON tp.id=t.topic_id
   WHERE t.unit_id=$1 AND t.created_at>=now()-($2*2)*interval '1 day' AND ($3='' OR t.category=$3)
   GROUP BY 1,2,3,4 ORDER BY volume DESC,subject`,
        [unit, days, text(request.query.category ?? "", 100, false)],
      );
      return {
        days,
        items: items.map((r) => ({
          ...r,
          change: r.previous
            ? Math.round(((r.volume - r.previous) / r.previous) * 100)
            : null,
          queueUrl:
            "/central-equipe?" +
            new URLSearchParams({
              category: r.topic_id ? "" : r.category,
              ...(r.topic_id ? { topicId: r.topic_id } : {}),
              days: String(days),
              unidade: unit,
            }),
        })),
      };
    },
  );
  app.get("/v1/central/topics", { preHandler: readers }, async (r) => ({
    items: await rows(
      "SELECT * FROM central_topics WHERE unit_id=$1 ORDER BY name",
      [await requireUnit(r, r.query.unitId)],
    ),
  }));
  app.post("/v1/central/topics", { preHandler: editors }, async (r) => {
    const unit = await requireUnit(r, r.body?.unitId);
    const {
      rows: [topic],
    } = await pool.query(
      "INSERT INTO central_topics(unit_id,name) VALUES($1,$2) ON CONFLICT(unit_id,name) DO UPDATE SET name=EXCLUDED.name RETURNING *",
      [unit, text(r.body?.name, 100)],
    );
    return topic;
  });
  app.post(
    "/v1/central/tickets/:id/topic",
    { preHandler: editors },
    async (r) =>
      transaction(pool, async (db) => {
        const t = await one(db, "tickets", r.params.id);
        await requireUnit(r, t.unit_id, db);
        let topic = null;
        if (r.body?.topicId) {
          topic = await one(db, "central_topics", r.body.topicId);
          if (topic.unit_id !== t.unit_id)
            throw badRequest("O assunto pertence a outra unidade.");
        }
        await db.query("UPDATE tickets SET topic_id=$2 WHERE id=$1", [
          t.id,
          topic?.id ?? null,
        ]);
        await audit(db, r, "ticket_grouped", t.id);
        return { ok: true };
      }),
  );
  app.get("/v1/central/articles", { preHandler: readers }, async (r) => ({
    items: await rows(
      "SELECT * FROM service_articles WHERE unit_id=$1 ORDER BY updated_at DESC",
      [await requireUnit(r, r.query.unitId)],
    ),
  }));
  app.post(
    "/v1/central/articles/from-ticket/:id",
    { preHandler: editors },
    async (r) =>
      transaction(pool, async (db) => {
        const t = await one(db, "tickets", r.params.id);
        const unit = await requireUnit(r, t.unit_id, db);
        if (!t.answer)
          throw badRequest(
            "Registre uma resposta antes de criar a orientação.",
          );
        const {
          rows: [article],
        } = await db.query(
          `INSERT INTO service_articles(unit_id,title,body,category,source_ticket_id,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
          [
            unit,
            "Orientação sobre " + t.category,
            t.answer,
            t.category,
            t.id,
            r.user.id,
          ],
        );
        await audit(db, r, "article_drafted", article.id);
        return article;
      }),
  );
  app.post("/v1/central/articles", { preHandler: editors }, async (r) =>
    saveArticle(r),
  );
  app.put("/v1/central/articles/:id", { preHandler: editors }, async (r) =>
    saveArticle(r),
  );
  async function saveArticle(r) {
    return transaction(pool, async (db) => {
      const b = r.body ?? {},
        old = r.params?.id
          ? await one(db, "service_articles", r.params.id)
          : null;
      const unit = await requireUnit(r, old?.unit_id ?? b.unitId, db);
      if (!["draft", "published", "archived"].includes(b.status))
        throw badRequest("Situação inválida.");
      reviewed(b);
      const values = [
        unit,
        text(b.title, 100),
        text(b.body, 5000),
        text(b.category ?? "", 100, false),
        text(b.sector ?? "", 150, false),
        official(b.officialUrl),
        b.status,
        r.user.id,
      ];
      if (b.status === "published" && !values[4])
        throw badRequest("Informe o setor responsável.");
      const {
        rows: [a],
      } = old
        ? await db.query(
            `UPDATE service_articles SET title=$1,body=$2,category=$3,sector=$4,official_url=$5,status=$6,reviewed_at=CASE WHEN $6='published' THEN now() ELSE reviewed_at END,updated_at=now() WHERE id=$7 RETURNING *`,
            [...values.slice(1, 7), old.id],
          )
        : await db.query(
            `INSERT INTO service_articles(unit_id,title,body,category,sector,official_url,status,created_by,reviewed_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,CASE WHEN $7='published' THEN now() END) RETURNING *`,
            values,
          );
      await audit(db, r, "article_" + b.status, a.id);
      return a;
    });
  }
  app.post(
    "/v1/central/articles/:id/campaign",
    { preHandler: editors },
    async (r) =>
      transaction(pool, async (db) => {
        const a = await one(db, "service_articles", r.params.id);
        await requireUnit(r, a.unit_id, db);
        const {
          rows: [c],
        } = await db.query(
          `INSERT INTO campaigns(title,subject,body,template_key,channel,filters,created_by,unit_id) VALUES($1,$1,$2,'general','email',$3,$4,$5) RETURNING id`,
          [
            a.title,
            a.body,
            {
              audiences: ["students"],
              unitIds: [a.unit_id],
              courses: [],
              scope: "Todos",
              stage: "Todas",
              course: "Todos",
              period: "",
            },
            r.user.id,
            a.unit_id,
          ],
        );
        await audit(db, r, "article_campaign", c.id);
        return { id: c.id, url: "/avisos?campanha=" + c.id };
      }),
  );
  app.get("/public/guide", async (r) => ({
    items: await rows(
      `SELECT a.id,a.unit_id,u.name AS unit,a.title,a.body,a.category,a.sector,a.official_url,a.reviewed_at FROM service_articles a JOIN institution_units u ON u.id=a.unit_id WHERE a.status='published' AND a.unit_id=ANY($1::uuid[]) AND ($2='' OR a.unit_id::text=$2) AND ($3='' OR a.title ILIKE '%'||$3||'%' OR a.body ILIKE '%'||$3||'%') AND ($4='' OR a.category=$4) ORDER BY a.title LIMIT 100`,
      [
        await publishedUnits(),
        text(r.query.unitId ?? "", 50, false),
        text(r.query.q ?? "", 150, false),
        text(r.query.category ?? "", 100, false),
      ],
    ),
  }));

  app.get(
    "/v1/campaigns/:id/publication",
    { preHandler: readers },
    async (r) => {
      const c = await one(pool, "campaigns", r.params.id);
      await requireUnit(r, c.unit_id);
      return (
        (
          await rows(
            "SELECT * FROM campaign_publications WHERE campaign_id=$1",
            [c.id],
          )
        )[0] ?? {
          status: "draft",
          is_public: false,
          topic: "",
          course: "",
          event_at: null,
        }
      );
    },
  );
  app.put("/v1/campaigns/:id/publication", { preHandler: editors }, async (r) =>
    transaction(pool, async (db) => {
      const c = await one(db, "campaigns", r.params.id);
      await requireUnit(r, c.unit_id, db);
      const b = r.body ?? {};
      if (c.archived_at || c.status === "cancelled")
        throw conflict("Campanha cancelada ou arquivada.");
      if (!["draft", "published", "archived"].includes(b.status))
        throw badRequest("Situação inválida.");
      if (
        b.status === "published" &&
        (b.isPublic !== true || b.reviewed !== true)
      )
        throw badRequest(
          "Marque como público e confirme a revisão antes de publicar.",
        );
      const {
        rows: [p],
      } = await db.query(
        `INSERT INTO campaign_publications(campaign_id,is_public,status,topic,course,event_at,public_title,public_body,published_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,CASE WHEN $3='published' THEN now() END)
   ON CONFLICT(campaign_id) DO UPDATE SET is_public=EXCLUDED.is_public,status=EXCLUDED.status,topic=EXCLUDED.topic,course=EXCLUDED.course,event_at=EXCLUDED.event_at,public_title=EXCLUDED.public_title,public_body=EXCLUDED.public_body,published_at=EXCLUDED.published_at,updated_at=now() RETURNING *`,
        [
          c.id,
          b.isPublic === true,
          b.status,
          text(b.topic ?? "", 100, false),
          text(b.course ?? "", 100, false),
          b.eventAt ? date(b.eventAt) : null,
          c.title,
          c.body,
        ],
      );
      await audit(db, r, "board_" + b.status, c.id);
      return p;
    }),
  );
  app.get("/public/board", async (r) => ({
    items: await rows(
      `SELECT p.campaign_id AS id,p.public_title AS title,p.public_body AS body,p.topic,p.course,p.event_at,p.published_at,c.unit_id,u.name AS unit FROM campaign_publications p JOIN campaigns c ON c.id=p.campaign_id JOIN institution_units u ON u.id=c.unit_id WHERE p.status='published' AND p.is_public AND c.archived_at IS NULL AND c.status<>'cancelled' AND c.unit_id=ANY($1::uuid[]) AND ($2='' OR c.unit_id::text=$2) AND ($3='' OR p.course='' OR p.course=$3) AND ($4='' OR p.topic=$4) ORDER BY p.published_at DESC LIMIT 100`,
      [
        await publishedUnits(),
        text(r.query.unitId ?? "", 50, false),
        text(r.query.course ?? "", 100, false),
        text(r.query.topic ?? "", 100, false),
      ],
    ),
  }));
  app.get(
    "/v1/campaigns/:id/recent-overlap",
    { preHandler: editors },
    async (r) => {
      const c = await one(pool, "campaigns", r.params.id);
      await requireUnit(r, c.unit_id);
      // Usa apenas histórico da mesma unidade autorizada; destinatários nunca são públicos.
      const audience = await recipients(pool, c.filters, 5001);
      return {
        items: await rows(
          `SELECT other.id,other.title,other.subject,other.approved_at,count(DISTINCT lower(rec.destination))::int AS recipients FROM campaigns other JOIN campaign_recipients rec ON rec.campaign_id=other.id JOIN mail_queue m ON m.recipient_id=rec.id WHERE other.unit_id=$1 AND other.id<>$2 AND other.approved_at>now()-interval '7 days' AND lower(other.subject)=lower($3) AND other.status<>'cancelled' AND lower(rec.destination)=ANY($4::text[]) AND m.status IN ('test','accepted') GROUP BY other.id ORDER BY other.approved_at DESC`,
          [
            c.unit_id,
            c.id,
            c.subject,
            audience.items.map((p) => p.destination.toLowerCase()),
          ],
        ),
        note: "Pessoas do público atual já tiveram envio aceito ou registrado em teste com este mesmo assunto nos últimos 7 dias. A aceitação não comprova leitura.",
      };
    },
  );

  app.get("/v1/central/slots", { preHandler: readers }, async (r) => ({
    items: await rows(
      `SELECT s.*,(SELECT count(*)::int FROM service_bookings b WHERE b.slot_id=s.id AND b.status='confirmed') AS booked FROM service_slots s WHERE s.unit_id=$1 ORDER BY starts_at DESC LIMIT 200`,
      [await requireUnit(r, r.query.unitId)],
    ),
  }));
  app.post("/v1/central/slots", { preHandler: editors }, async (r) => {
    const b = r.body ?? {},
      unit = await requireUnit(r, b.unitId),
      start = date(b.startsAt),
      end = date(b.endsAt),
      cap = Number(b.capacity);
    if (
      start <= new Date() ||
      end <= start ||
      !Number.isInteger(cap) ||
      cap < 1 ||
      cap > 100
    )
      throw badRequest("Revise o horário futuro e a capacidade (1 a 100).");
    const {
      rows: [s],
    } = await pool.query(
      `INSERT INTO service_slots(unit_id,service,sector,starts_at,ends_at,capacity,published,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [
        unit,
        text(b.service, 150),
        text(b.sector, 150),
        start,
        end,
        cap,
        b.published === true,
        r.user.id,
      ],
    );
    return s;
  });
  app.post(
    "/v1/central/slots/:id/publication",
    { preHandler: editors },
    async (r) => {
      const s = await one(pool, "service_slots", r.params.id);
      await requireUnit(r, s.unit_id);
      await pool.query("UPDATE service_slots SET published=$2 WHERE id=$1", [
        s.id,
        r.body?.published === true,
      ]);
      return { ok: true };
    },
  );
  app.get(
    "/v1/central/slots/:id/bookings",
    { preHandler: editors },
    async (r) => {
      const s = await one(pool, "service_slots", r.params.id);
      await requireUnit(r, s.unit_id);
      return {
        items: await rows(
          "SELECT id,name,email,status,created_at,ticket_id FROM service_bookings WHERE slot_id=$1 ORDER BY created_at",
          [s.id],
        ),
      };
    },
  );
  app.get("/public/slots", async (r) => ({
    items: await rows(
      `SELECT s.id,s.unit_id,u.name AS unit,s.service,s.sector,s.starts_at,s.ends_at,GREATEST(0,s.capacity-(SELECT count(*)::int FROM service_bookings b WHERE b.slot_id=s.id AND b.status='confirmed')) AS available FROM service_slots s JOIN institution_units u ON u.id=s.unit_id WHERE s.published AND s.starts_at>now() AND s.unit_id=ANY($1::uuid[]) AND ($2='' OR s.unit_id::text=$2) ORDER BY s.starts_at LIMIT 100`,
      [await publishedUnits(), text(r.query.unitId ?? "", 50, false)],
    ),
  }));
  app.post("/public/bookings", async (r, reply) => {
    await limit(r, "booking");
    const b = r.body ?? {};
    validId(b.requestId);
    if (b.website) throw badRequest("Solicitação inválida.");
    if (!validEmail(b.email)) throw badRequest("Informe um e-mail válido.");
    const name = text(b.name, 150),
      email = b.email.toLowerCase().trim(),
      token = randomBytes(32).toString("hex");
    return transaction(pool, async (db) => {
      // A linha do horário serializa a disputa pela última vaga, inclusive entre processos.
      validId(b.slotId);
      const {
        rows: [s],
      } = await db.query("SELECT * FROM service_slots WHERE id=$1 FOR UPDATE", [
        b.slotId,
      ]);
      if (
        !s ||
        !s.published ||
        new Date(s.starts_at) <= new Date() ||
        !(await publishedUnits(db)).includes(s.unit_id)
      )
        throw notFound("Plantão indisponível.");
      const {
        rows: [existing],
      } = await db.query(
        "SELECT id FROM service_bookings WHERE request_id=$1",
        [b.requestId],
      );
      if (existing)
        throw conflict(
          "Solicitação já registrada. Consulte o comprovante ou seu e-mail.",
        );
      const {
        rows: [n],
      } = await db.query(
        "SELECT count(*)::int AS count FROM service_bookings WHERE slot_id=$1 AND status='confirmed'",
        [s.id],
      );
      if (n.count >= s.capacity)
        throw conflict(
          "As vagas deste horário foram preenchidas. Escolha outro plantão.",
        );
      if (
        (
          await db.query(
            "SELECT 1 FROM service_bookings WHERE slot_id=$1 AND lower(email)=$2 AND status='confirmed'",
            [s.id, email],
          )
        ).rowCount
      )
        throw conflict("Já existe uma reserva para este e-mail neste horário.");
      let ticketId = null;
      if (b.ticketToken) {
        const {
          rows: [t],
        } = await db.query(
          "SELECT id,unit_id FROM tickets WHERE access_hash=$1",
          [hash(text(b.ticketToken, 64))],
        );
        if (!t || t.unit_id !== s.unit_id)
          throw badRequest("O atendimento não pertence a esta unidade.");
        ticketId = t.id;
      }
      const {
        rows: [booking],
      } = await db.query(
        "INSERT INTO service_bookings(slot_id,name,email,ticket_id,access_hash,request_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING id",
        [s.id, name, email, ticketId, hash(token), b.requestId],
      );
      const config = await settings(db),
        base =
          config.baseUrl || `http://localhost:${process.env.WEB_PORT || 4173}`;
      if (mailConfig().mode === "smtp" && !base.startsWith("https://"))
        throw badRequest(
          "Configure a URL pública HTTPS para enviar comprovantes.",
        );
      const link = base + "/central/?aba=plantoes#reserva=" + token;
      const message = `Reserva de ${s.service}\n${new Date(s.starts_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}\nSetor: ${s.sector}\nConsultar ou cancelar: ${link}`;
      await queueMail(db, {
        key: "booking.confirmation:" + booking.id,
        bookingId: booking.id,
        unitId: s.unit_id,
        destination: email,
        subject: "Confirmação de plantão",
        body: message,
      });
      const reminderAt = new Date(
        new Date(s.starts_at).getTime() - 24 * 3600000,
      );
      if (reminderAt > new Date()) {
        const mail = await queueMail(db, {
          key: "booking.reminder:" + booking.id,
          bookingId: booking.id,
          unitId: s.unit_id,
          destination: email,
          subject: "Lembrete de plantão",
          body: message,
        });
        await db.query("UPDATE jobs SET run_at=$2 WHERE idempotency_key=$1", [
          "mail.dispatch." + mail,
          reminderAt,
        ]);
      }
      reply.code(201);
      return {
        id: booking.id,
        token,
        link,
        testMode: mailConfig().mode === "test",
      };
    });
  });
  app.post("/public/bookings/access", async (r) => {
    await limit(r, "booking-access");
    const b = await bookingView(pool, r.body?.token);
    return {
      id: b.id,
      service: b.service,
      starts_at: b.starts_at,
      ends_at: b.ends_at,
      status: b.status,
    };
  });
  app.post("/public/bookings/cancel", async (r) => {
    await limit(r, "booking-cancel");
    return transaction(pool, async (db) => {
      const b = await bookingView(db, r.body?.token);
      await db.query("SELECT id FROM service_slots WHERE id=$1 FOR UPDATE", [
        b.slot_id,
      ]);
      await db.query(
        "UPDATE service_bookings SET status='cancelled' WHERE id=$1",
        [b.id],
      );
      await db.query(
        "UPDATE mail_queue SET status='skipped',error='Reserva cancelada' WHERE booking_id=$1 AND status IN ('pending','transient')",
        [b.id],
      );
      await db.query(
        "UPDATE jobs SET status='cancelled' WHERE idempotency_key IN (SELECT 'mail.dispatch.'||id FROM mail_queue WHERE booking_id=$1) AND status IN ('pending','failed')",
        [b.id],
      );
      return { ok: true };
    });
  });

  app.get("/v1/central/polls", { preHandler: readers }, async (r) => ({
    items: await rows(
      "SELECT * FROM academic_polls WHERE unit_id=$1 ORDER BY created_at DESC LIMIT 200",
      [await requireUnit(r, r.query.unitId)],
    ),
  }));
  app.post("/v1/central/polls", { preHandler: editors }, async (r) =>
    transaction(pool, async (db) => {
      const b = r.body ?? {},
        unit = await requireUnit(r, b.unitId, db);
      if (
        !Array.isArray(b.options) ||
        b.options.length < 2 ||
        b.options.length > 6
      )
        throw badRequest("Informe de 2 a 6 opções.");
      const options = b.options.map((v) => text(v, 150));
      if (new Set(options).size !== options.length)
        throw badRequest("As opções devem ser diferentes.");
      if (b.ticketId) {
        const t = await one(db, "tickets", b.ticketId);
        if (t.unit_id !== unit)
          throw badRequest("Atendimento de outra unidade.");
      }
      if (b.eventId) {
        const e = await one(db, "calendar_events", b.eventId);
        if (r.user.role !== "admin" && e.owner_id !== r.user.id)
          throw new HttpError(
            403,
            "forbidden",
            "Selecione um evento sob sua responsabilidade.",
          );
      }
      const {
        rows: [p],
      } = await db.query(
        `INSERT INTO academic_polls(unit_id,title,question,options,status,event_id,ticket_id,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [
          unit,
          text(b.title, 100),
          text(b.question, 500),
          JSON.stringify(options),
          b.published ? "published" : "draft",
          b.eventId || null,
          b.ticketId || null,
          r.user.id,
        ],
      );
      return p;
    }),
  );
  app.post(
    "/v1/central/polls/:id/status",
    { preHandler: editors },
    async (r) => {
      const p = await one(pool, "academic_polls", r.params.id);
      await requireUnit(r, p.unit_id);
      if (!["draft", "published", "closed"].includes(r.body?.status))
        throw badRequest("Situação inválida.");
      await pool.query("UPDATE academic_polls SET status=$2 WHERE id=$1", [
        p.id,
        r.body.status,
      ]);
      return { ok: true };
    },
  );
  app.get(
    "/v1/central/polls/:id/results",
    { preHandler: readers },
    async (r) => {
      const p = await one(pool, "academic_polls", r.params.id);
      await requireUnit(r, p.unit_id);
      return {
        poll: p,
        items: await rows(
          "SELECT choice,count(*)::int AS total FROM academic_poll_votes WHERE poll_id=$1 GROUP BY choice ORDER BY choice",
          [p.id],
        ),
      };
    },
  );
  app.get(
    "/v1/central/polls/:id/responses",
    { preHandler: editors },
    async (r) => {
      const p = await one(pool, "academic_polls", r.params.id);
      await requireUnit(r, p.unit_id);
      if (r.user.role !== "admin" && p.created_by !== r.user.id)
        throw new HttpError(
          403,
          "forbidden",
          "Somente o responsável e administradores consultam respostas individuais.",
        );
      return {
        items: await rows(
          "SELECT choice,comment,created_at FROM academic_poll_votes WHERE poll_id=$1 ORDER BY created_at LIMIT 1000",
          [p.id],
        ),
      };
    },
  );
  app.post(
    "/v1/central/polls/:id/feedback",
    { preHandler: editors },
    async (r) =>
      transaction(pool, async (db) => {
        const p = await one(db, "academic_polls", r.params.id);
        await requireUnit(r, p.unit_id, db);
        const b = r.body ?? {};
        const body =
          "O que ouvimos\n" +
          text(b.heard, 2000) +
          "\n\nO que foi feito\n" +
          text(b.done, 2000);
        const {
          rows: [c],
        } = await db.query(
          `INSERT INTO campaigns(title,subject,body,template_key,channel,filters,unit_id,created_by) VALUES($1,$1,$2,'general','email',$3,$4,$5) RETURNING id`,
          [
            "Devolutiva: " + p.title.slice(0, 85),
            body,
            { audiences: ["students"], unitIds: [p.unit_id], courses: [] },
            p.unit_id,
            r.user.id,
          ],
        );
        await audit(db, r, "poll_feedback_drafted", c.id);
        return { id: c.id, url: "/avisos?campanha=" + c.id };
      }),
  );
  app.post("/public/polls", async (r) => ({
    items: await rows(
      `SELECT id,unit_id,title,question,options FROM academic_polls WHERE status='published' AND unit_id=ANY($1::uuid[]) AND ($2='' OR unit_id::text=$2) AND (ticket_id IS NULL OR ticket_id=(SELECT id FROM tickets WHERE access_hash=$3)) ORDER BY created_at DESC LIMIT 50`,
      [
        await publishedUnits(),
        text(r.body?.unitId ?? "", 50, false),
        hash(text(r.body?.ticketToken ?? "", 64, false)),
      ],
    ),
  }));
  app.post("/public/polls/:id/vote", async (r) => {
    await limit(r, "vote");
    return transaction(pool, async (db) => {
      const b = r.body ?? {};
      validId(b.voterId);
      const p = await one(db, "academic_polls", r.params.id);
      if (
        p.status !== "published" ||
        !(await publishedUnits(db)).includes(p.unit_id)
      )
        throw notFound("Enquete indisponível.");
      if (p.ticket_id) {
        const {
          rows: [t],
        } = await db.query("SELECT id FROM tickets WHERE access_hash=$1", [
          hash(text(b.ticketToken ?? "", 64, false)),
        ]);
        if (t?.id !== p.ticket_id) throw notFound("Enquete indisponível.");
      }
      if (
        !Number.isInteger(b.choice) ||
        b.choice < 0 ||
        b.choice >= p.options.length
      )
        throw badRequest("Escolha uma opção.");
      await db.query(
        "INSERT INTO academic_poll_votes(poll_id,voter_hash,choice,comment) VALUES($1,$2,$3,$4) ON CONFLICT(poll_id,voter_hash) DO NOTHING",
        [
          p.id,
          hash(b.voterId + ":" + p.id),
          b.choice,
          text(b.comment ?? "", 1000, false),
        ],
      );
      return { ok: true };
    });
  });
}
