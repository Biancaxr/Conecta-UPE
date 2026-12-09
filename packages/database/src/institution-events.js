/** Eventos e ações idempotentes, compartilhados pela API e pelo worker. `db` está em transação. */
export async function recordInstitutionEvent(
  db,
  { unitId, type, key, payload },
) {
  const {
    rows: [event],
  } = await db.query(
    `INSERT INTO crm_events(unit_id,type,source_key,payload) VALUES($1,$2,$3,$4)
    ON CONFLICT(source_key) DO UPDATE SET source_key=EXCLUDED.source_key RETURNING *`,
    [unitId, type, key, payload],
  );
  await applyInstitutionEvent(db, event);
  return event;
}

export async function applyInstitutionEvent(db, event) {
  const code =
    event.type === "participation.confirmed"
      ? "participation_relationship"
      : event.type === "task.overdue"
        ? "overdue_followup"
        : null;
  if (!code) return;
  const {
    rows: [rule],
  } = await db.query(
    "SELECT enabled FROM institution_automation_rules WHERE unit_id=$1 AND code=$2",
    [event.unit_id, code],
  );
  if (!rule?.enabled) return;
  const {
    rows: [run],
  } = await db.query(
    `INSERT INTO institution_automation_runs(event_id,code,outcome) VALUES($1,$2,'processing')
    ON CONFLICT(event_id,code) DO NOTHING RETURNING id`,
    [event.id, code],
  );
  if (!run) return;
  let count = 0;
  if (code === "participation_relationship") {
    const result = await db.query(
      `INSERT INTO person_relationships(person_id,unit_id,type,stage,course,current,project_id,started_on)
      SELECT p.id,e.unit_id,'Extensão','Vínculo ativo',e.course,true,e.id,(now() AT TIME ZONE 'America/Sao_Paulo')::date
      FROM people p JOIN project_participants a ON a.person_id=p.id JOIN extension_projects e ON e.id=a.project_id
      WHERE a.id=$1 AND a.status IN ('confirmed','completed') AND p.archived_at IS NULL AND e.status='active'
      ON CONFLICT(person_id,project_id) WHERE project_id IS NOT NULL DO NOTHING`,
      [event.payload.participantId],
    );
    count = result.rowCount;
  } else {
    const result = await db.query(
      `INSERT INTO tasks(title,description,person_id,owner_id,owner_label,due_date,priority,status,automation_event_id)
      SELECT left('Acompanhar prazo: '||t.title,120),'Acompanhamento do processo: '||t.title||'. Prazo original: '||to_char(t.due_date,'DD/MM/YYYY')||'. Regra: prazo vencido.',
        t.person_id,t.owner_id,t.owner_label,(now() AT TIME ZONE 'America/Sao_Paulo')::date+1,'medium','todo',$1::uuid
      FROM tasks t WHERE t.id=$2 AND t.archived_at IS NULL AND t.status IN ('todo','in_progress') AND t.automation_event_id IS NULL
        AND t.due_date<(now() AT TIME ZONE 'America/Sao_Paulo')::date
      ON CONFLICT(automation_event_id) DO NOTHING`,
      [event.id, event.payload.taskId],
    );
    count = result.rowCount;
  }
  await db.query(
    "UPDATE institution_automation_runs SET outcome=$2 WHERE id=$1",
    [run.id, count ? "created" : "skipped"],
  );
  await db.query(
    `INSERT INTO audit_log(actor_label,action,entity_type,entity_id,details)
    VALUES('Automação institucional','automation.executed','crm_event',$1,$2)`,
    [
      event.id,
      {
        code,
        sourceKey: event.source_key,
        outcome: count ? "created" : "skipped",
      },
    ],
  );
}
