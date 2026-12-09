import { createHash } from "node:crypto";
import { pool, closeDatabase } from "./index.js";
const unit = "00000000-0000-0000-0000-000000000001";
const id = (n) => `df000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const db = await pool.connect();
try {
  await db.query("BEGIN");
  await db.query("SELECT pg_advisory_xact_lock(73421682)");
  const {
    rows: [admin],
  } = await db.query(
    "SELECT id FROM users WHERE role='admin' AND status='active' ORDER BY created_at LIMIT 1",
  );
  if (!admin)
    throw new Error("Crie o administrador antes de carregar os exemplos.");
  await db.query(
    "INSERT INTO central_topics(id,unit_id,name) VALUES($1,$2,'Documentos de matrícula [TESTE]') ON CONFLICT DO NOTHING",
    [id(1), unit],
  );
  for (let i = 0; i < 3; i++) {
    const token = createHash("sha256")
      .update("upe-portal-fixture-" + i)
      .digest("base64url");
    await db.query(
      `INSERT INTO tickets(id,title,requester,category,status,unit_id,reply_email,message,course,protocol,access_hash,topic_id,answer,assigned_to)
   VALUES($1,'[TESTE] Dúvida sobre documentos de matrícula',$2,'Matrícula',$3,$4,$5,'[TESTE] Quais documentos preciso para matrícula?',$6,$7,$8,$9,$10,$11) ON CONFLICT DO NOTHING`,
      [
        id(10 + i),
        [
          "Ana Clara [TESTE]",
          "Bruno Santos [TESTE]",
          "Camila Oliveira [TESTE]",
        ][i],
        i === 0 ? "resolved" : "open",
        unit,
        `central${i}@example.test`,
        i % 2 ? "Administração" : "Sistemas de Informação",
        "UPE-TESTE-PORTAL-" + (i + 1),
        createHash("sha256").update(token).digest("hex"),
        id(1),
        i === 0
          ? "[TESTE] Solicite à secretaria acadêmica a lista oficial de documentos de matrícula. Confirme prazos e canais no site institucional."
          : "",
        i === 0 ? admin.id : null,
      ],
    );
    // Corrige somente o formato antigo dos três links fictícios; links válidos são preservados.
    await db.query('UPDATE tickets SET access_hash=$2 WHERE id=$1 AND access_hash=$3',[
      id(10+i),createHash('sha256').update(token).digest('hex'),
      createHash('sha256').update(Buffer.from(token,'base64url').toString('hex')).digest('hex'),
    ]);
    await db.query(
      `INSERT INTO ticket_messages(id,ticket_id,body,author) SELECT $1,id,message,requester FROM tickets WHERE id=$2 ON CONFLICT DO NOTHING`,
      [id(50 + i), id(10 + i)],
    );
    if (i === 0)
      await db.query(
        `INSERT INTO ticket_messages(id,ticket_id,body,author) SELECT $1,id,answer,'Equipe [TESTE]' FROM tickets WHERE id=$2 ON CONFLICT DO NOTHING`,
        [id(60), id(10)],
      );
  }
  await db.query(
    `INSERT INTO service_slots(id,unit_id,service,sector,starts_at,ends_at,capacity,published,created_by) VALUES($1,$2,'Orientações de matrícula [TESTE]','Secretaria acadêmica [TESTE]',date_trunc('day',now())+interval '3 days 17 hours',date_trunc('day',now())+interval '3 days 18 hours',2,true,$3) ON CONFLICT DO NOTHING`,
    [id(30), unit, admin.id],
  );
  await db.query(
    `INSERT INTO academic_polls(id,unit_id,title,question,options,status,created_by) VALUES($1,$2,'Orientação de matrícula [TESTE]','Você encontrou a orientação de que precisava?','["Sim","Ainda preciso de ajuda"]','published',$3) ON CONFLICT DO NOTHING`,
    [id(40), unit, admin.id],
  );
  await db.query("COMMIT");
  console.info(
    "Exemplos identificados com [TESTE]: 3 dúvidas, 1 assunto, 1 plantão e 1 enquete. Nenhum e-mail disparado; registros existentes preservados.",
  );
} catch (e) {
  await db.query("ROLLBACK");
  console.error(e.message);
  process.exitCode = 1;
} finally {
  db.release();
  await closeDatabase();
}
