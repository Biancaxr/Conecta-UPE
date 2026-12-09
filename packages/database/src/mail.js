import nodemailer from "nodemailer";
import { pool } from "./index.js";
export const validEmail = (value) =>
  typeof value === "string" &&
  value.length <= 254 &&
  /^[^\s@<>\r\n]+@[^\s@<>\r\n]+\.[^\s@<>\r\n]+$/.test(value);
export function mailConfig() {
  const mode = process.env.MAIL_MODE || "test";
  const missing = [],
    smtpMissing = [];
  for (const key of [
    "MAIL_FROM",
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_USER",
    "SMTP_PASSWORD",
  ])
    if (!process.env[key]) smtpMissing.push(key);
  if (!["test", "smtp"].includes(mode))
    missing.push("MAIL_MODE (test ou smtp)");
  if (mode === "smtp")
    for (const key of [
      "MAIL_FROM",
      "SMTP_HOST",
      "SMTP_PORT",
      "SMTP_USER",
      "SMTP_PASSWORD",
    ])
      if (!process.env[key]) missing.push(key);
  if (mode === "smtp" && !validEmail(process.env.MAIL_FROM))
    missing.push("MAIL_FROM válido");
  if (mode === "smtp" && !/^\d+$/.test(process.env.SMTP_PORT || ""))
    missing.push("SMTP_PORT válido");
  return {
    mode,
    ready: missing.length === 0,
    missing,
    smtpMissing,
    from: process.env.MAIL_FROM || "",
    external: mode === "smtp",
  };
}
export async function queueMail(
  db,
  {
    key,
    recipientId = null,
    ticketId = null,
    bookingId = null,
    unitId = null,
    destination,
    subject,
    body,
  },
) {
  if (
    !validEmail(destination) ||
    typeof subject !== "string" ||
    /[\r\n]/.test(subject)
  )
    throw new Error("Destinatário ou assunto inválido.");
  const {
    rows: [m],
  } = await db.query(
    `INSERT INTO mail_queue(dedupe_key,recipient_id,ticket_id,unit_id,destination,subject,body,booking_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(dedupe_key) DO UPDATE SET dedupe_key=EXCLUDED.dedupe_key RETURNING id`,
    [
      key,
      recipientId,
      ticketId,
      unitId,
      destination.toLowerCase(),
      subject,
      body,
      bookingId,
    ],
  );
  await db.query(
    `INSERT INTO jobs(type,payload,idempotency_key) VALUES('mail.dispatch',$1,$2) ON CONFLICT(idempotency_key) DO NOTHING`,
    [{ mailId: m.id }, `mail.dispatch.${m.id}`],
  );
  return m.id;
}
export async function dispatchMail(job, { signal }) {
  signal.throwIfAborted();
  const config = mailConfig();
  const db = await pool.connect();
  let message;
  try {
    await db.query("BEGIN");
    const {
      rows: [lease],
    } = await db.query(
      `SELECT 1 FROM jobs WHERE id=$1 AND status='running' AND lock_token=$2 FOR UPDATE`,
      [job.id, job.lock_token],
    );
    if (!lease) throw new Error("Job lease lost");
    const {
      rows: [m],
    } = await db.query("SELECT * FROM mail_queue WHERE id=$1 FOR UPDATE", [
      job.payload.mailId,
    ]);
    if (!m) throw new Error("Mensagem não encontrada.");
    if (
      ["test", "accepted", "failed", "unknown", "skipped"].includes(m.status)
    ) {
      await db.query("COMMIT");
      return;
    }
    if (m.status === "processing") {
      await db.query(
        "UPDATE mail_queue SET status='unknown',error='Execução interrompida após início da submissão; verificar antes de reenviar.' WHERE id=$1",
        [m.id],
      );
      await db.query(
        "INSERT INTO mail_events(mail_id,status,detail) VALUES($1,'unknown','Resultado externo incerto; reenvio automático bloqueado.')",
        [m.id],
      );
      await db.query("COMMIT");
      return;
    }
    if (m.booking_id) {
      const {rows:[booking]} = await db.query('SELECT status FROM service_bookings WHERE id=$1',[m.booking_id]);
      if (!booking || booking.status !== 'confirmed') {
        await db.query("UPDATE mail_queue SET status='skipped',error='Reserva cancelada' WHERE id=$1",[m.id]);
        await db.query('COMMIT');
        return;
      }
    }
    if (!config.ready) throw new Error("Configuração de e-mail incompleta.");
    if (m.recipient_id) {
      const {
        rows: [p],
      } = await db.query(
        `SELECT p.*,c.status AS campaign_status,c.archived_at AS campaign_archived,r.destination AS approved_destination FROM campaign_recipients r JOIN people p ON p.id=r.person_id JOIN campaigns c ON c.id=r.campaign_id WHERE r.id=$1`,
        [m.recipient_id],
      );
      const destinations = p
        ? [p.institutional_email, p.personal_email]
            .filter(validEmail)
            .map((v) => v.toLowerCase())
        : [];
      if (
        !p ||
        p.archived_at ||
        p.campaign_archived ||
        !p.communication_consent ||
        p.campaign_status === "cancelled" ||
        !destinations.includes(m.destination)
      ) {
        await db.query(
          "UPDATE mail_queue SET status='skipped',error='Contato indisponível, cancelamento ou consentimento revogado.' WHERE id=$1",
          [m.id],
        );
        await db.query("COMMIT");
        return;
      }
    }
    await db.query(
      "UPDATE mail_queue SET status='processing',attempts=attempts+1,processing_at=now(),updated_at=now() WHERE id=$1",
      [m.id],
    );
    await db.query(
      "INSERT INTO mail_events(mail_id,status) VALUES($1,'processing')",
      [m.id],
    );
    message = { ...m, attempts: m.attempts + 1 };
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
  let status,
    providerId = null,
    error = "";
  try {
    signal.throwIfAborted();
    if (config.mode === "test") {
      if (
        (process.env.MAIL_TEST_FAIL_ONCE || "")
          .split(",")
          .includes(message.destination) &&
        message.attempts === 1
      ) {
        const e = new Error("Falha transitória de teste");
        e.responseCode = 451;
        throw e;
      }
      status = "test";
      providerId = `test:${message.id}`;
    } else {
      const transport = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: +process.env.SMTP_PORT,
        secure: process.env.SMTP_SECURE === "true",
        requireTLS: process.env.SMTP_SECURE !== "true",
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 20000,
        disableFileAccess: true,
        disableUrlAccess: true,
      });
      try {
        const info = await transport.sendMail({
          from: config.from,
          to: message.destination,
          subject: message.subject,
          text: message.body,
          messageId: `<${message.id}@upe-conecta.local>`,
        });
        if (!info.accepted?.length)
          throw Object.assign(new Error("Destinatário recusado"), {
            responseCode: 550,
          });
        status = "accepted";
        providerId = info.messageId;
      } finally {
        transport.close();
      }
    }
  } catch (e) {
    const code = Number(e.responseCode);
    status =
      code >= 400 && code < 500
        ? "transient"
        : code >= 500
          ? "failed"
          : config.mode === "test"
            ? "transient"
            : "unknown";
    error =
      status === "transient"
        ? "Falha temporária. Nova tentativa disponível."
        : status === "failed"
          ? "Endereço ou submissão recusados pelo provedor."
          : "Resultado incerto. Verifique o provedor antes de qualquer reenvio.";
  }
  await pool.query(
    "UPDATE mail_queue SET status=$2,provider_id=$3,error=$4,updated_at=now() WHERE id=$1",
    [message.id, status, providerId, error],
  );
  await pool.query(
    "INSERT INTO mail_events(mail_id,status,detail) VALUES($1,$2,$3)",
    [message.id, status, error],
  );
  if (status === "transient" && message.attempts < 3)
    throw new Error("Falha transitória de envio.");
}
