import { badRequest } from "../http-error.js";

export function cleanCriteria(value = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw badRequest("Critérios inválidos.");
  const result = {};
  for (const key of ["courses", "types", "stages"]) {
    const list = value[key] ?? [];
    if (
      !Array.isArray(list) ||
      list.length > 100 ||
      list.some((v) => typeof v !== "string" || !v.trim() || v.length > 100)
    )
      throw badRequest("Critérios inválidos.");
    result[key] = [...new Set(list.map((v) => v.trim()))];
  }
  for (const key of ["minPeriod", "maxPeriod"]) {
    const n = value[key];
    if (n !== undefined && n !== null && n !== "") {
      if (!Number.isInteger(n) || n < 1 || n > 20)
        throw badRequest("Período elegível deve estar entre 1 e 20.");
      result[key] = n;
    }
  }
  if (
    result.minPeriod &&
    result.maxPeriod &&
    result.minPeriod > result.maxPeriod
  )
    throw badRequest("Intervalo de períodos inválido.");
  return result;
}

export function evaluatePerson(person, relationships, criteria) {
  const candidates = relationships.length
    ? relationships
    : [
        {
          type: person.relationship_type,
          stage: person.journey_stage,
          course: person.course_or_department,
          period: person.academic_period,
        },
      ];
  const evaluations = candidates.map((r) => {
    const reasons = [],
      missing = [];
    let failed = false;
    if (
      r.current === false &&
      r.stage !== "Egresso" &&
      criteria.stages?.some(
        (s) => s === "Vínculo ativo" || s === "Pós-graduação",
      )
    ) {
      failed = true;
      reasons.push("Vínculo encerrado");
    }
    for (const [key, value, label] of [
      ["courses", r.course, "Curso"],
      ["types", r.type, "Vínculo"],
      ["stages", r.stage, "Etapa"],
    ]) {
      if (!criteria[key]?.length) continue;
      if (!value) missing.push(`${label} não informado`);
      else if (criteria[key].includes(value))
        reasons.push(
          `${label} contemplado${key === "stages" ? " pela regra" : ""}`,
        );
      else {
        reasons.push(`${label} fora dos critérios`);
        failed = true;
      }
    }
    if (criteria.minPeriod || criteria.maxPeriod) {
      if (r.period == null) missing.push("Período não informado");
      else if (
        (!criteria.minPeriod || r.period >= criteria.minPeriod) &&
        (!criteria.maxPeriod || r.period <= criteria.maxPeriod)
      )
        reasons.push("Período elegível");
      else {
        reasons.push("Período fora dos critérios");
        failed = true;
      }
    }
    return {
      status: failed
        ? "ineligible"
        : missing.length
          ? "needs_review"
          : "eligible",
      reasons: [...reasons, ...missing],
      relationshipId: r.id || null,
    };
  });
  evaluations.sort(
    (a, b) =>
      ["eligible", "needs_review", "ineligible"].indexOf(a.status) -
      ["eligible", "needs_review", "ineligible"].indexOf(b.status),
  );
  const result = evaluations[0];
  const destination =
    person.journey_stage === "Egresso"
      ? person.personal_email
      : person.institutional_email || person.personal_email;
  return {
    id: person.id,
    name: person.name,
    ...result,
    reasons: result.reasons.length
      ? result.reasons
      : ["Sem restrição adicional registrada"],
    canContact: !!(person.communication_consent && destination),
    destination: destination || "",
    consent: person.communication_consent,
  };
}

export async function evaluateAudience(db, criteria, user, limit = 5000) {
  const { rows: people } = await db.query(
    "SELECT * FROM people WHERE archived_at IS NULL ORDER BY name,id LIMIT $1",
    [limit + 1],
  );
  if (people.length > limit)
    throw badRequest("Refine a base: esta revisão aceita até 5.000 pessoas.");
  const { rows: relations } = await db.query(
    `SELECT r.* FROM person_relationships r JOIN institution_units u ON u.id=r.unit_id
    WHERE u.is_default OR $1::boolean OR EXISTS(SELECT 1 FROM unit_access a WHERE a.unit_id=u.id AND a.user_id=$2)`,
    [user.role === "admin", user.id],
  );
  const byPerson = new Map();
  for (const r of relations)
    byPerson.set(r.person_id, [...(byPerson.get(r.person_id) || []), r]);
  return people.map((p) =>
    evaluatePerson(p, byPerson.get(p.id) || [], criteria),
  );
}
