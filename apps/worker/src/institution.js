import { pool } from "@crm/database";
import {
  applyInstitutionEvent,
  recordInstitutionEvent,
} from "@crm/database/institution-events";

export async function scanInstitution(_job, { signal }) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    signal.throwIfAborted();
    const { rows: overdue } =
      await db.query(`SELECT t.id,to_char(t.due_date,'YYYY-MM-DD') AS due FROM tasks t
      WHERE archived_at IS NULL AND status IN ('todo','in_progress') AND automation_event_id IS NULL
        AND due_date<(now() AT TIME ZONE 'America/Sao_Paulo')::date
        AND NOT EXISTS(SELECT 1 FROM crm_events e WHERE source_key='task.overdue.'||t.id::text||'.'||to_char(t.due_date,'YYYY-MM-DD')) LIMIT 1000`);
    for (const task of overdue) {
      signal.throwIfAborted();
      await recordInstitutionEvent(db, {
        unitId: "00000000-0000-0000-0000-000000000001",
        type: "task.overdue",
        key: `task.overdue.${task.id}.${task.due}`,
        payload: { taskId: task.id, due: task.due },
      });
    }
    const { rows: events } =
      await db.query(`SELECT e.* FROM crm_events e WHERE NOT EXISTS(SELECT 1 FROM institution_automation_runs r WHERE r.event_id=e.id)
      ORDER BY e.created_at FOR UPDATE SKIP LOCKED LIMIT 1000`);
    for (const event of events) {
      signal.throwIfAborted();
      await applyInstitutionEvent(db, event);
    }
    await db.query(`INSERT INTO jobs(type,payload,run_at,idempotency_key) VALUES('institution.scan','{}',now()+interval '1 hour',
      'institution.scan.'||to_char(now()+interval '1 hour','YYYY-MM-DD-HH24')) ON CONFLICT(idempotency_key) DO NOTHING`);
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    db.release();
  }
}
