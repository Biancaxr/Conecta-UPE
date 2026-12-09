import { createHash } from "node:crypto";
import { badRequest } from "../http-error.js";
import { requireUnit, defaultUnit } from "../institution/access.js";
import { validEmail } from "@crm/database/mail";
const groups = ["students", "teachers", "staff", "alumni"];
export function advancedFilters(input) {
  if (input.audiences === undefined) return {};
  const result = {};
  for (const key of ["audiences", "unitIds", "courses"]) {
    const values = input[key] ?? [];
    if (
      !Array.isArray(values) ||
      values.length > 100 ||
      values.some((v) => typeof v !== "string" || v.length > 100)
    )
      throw badRequest("Filtros de público inválidos.");
    result[key] = [...new Set(values)];
  }
  if (result.audiences.some((v) => !groups.includes(v)))
    throw badRequest("Escolha um público válido.");
  if(!result.audiences.length||!result.unitIds.length)throw badRequest('Marque pelo menos um público e uma unidade antes de revisar o aviso.');
  for (const key of ["minPeriod", "maxPeriod"])
    if (input[key] !== undefined && input[key] !== "") {
      const n = Number(input[key]);
      if (!Number.isInteger(n) || n < 1 || n > 20)
        throw badRequest("Período deve estar entre 1 e 20.");
      result[key] = n;
    }
  if (result.minPeriod > result.maxPeriod)
    throw badRequest("Intervalo de períodos inválido.");
  return result;
}
export async function authorizeAudience(db, request, filters) {
  if (!filters.audiences) return;
  if (!filters.unitIds?.length) {
    const { rows } = await db.query(
      `SELECT id FROM institution_units u WHERE is_default OR $1 OR EXISTS(SELECT 1 FROM unit_access a WHERE a.unit_id=u.id AND a.user_id=$2)`,
      [request.user.role === "admin", request.user.id],
    );
    filters.unitIds = rows.map((r) => r.id);
  }
  for (const id of filters.unitIds) await requireUnit(request, id, db);
}
export async function expandedRecipients(db, filters, limit = 50) {
  const { rows } = await db.query(
    `SELECT p.*,COALESCE(jsonb_agg(jsonb_build_object('type',r.type,'stage',r.stage,'course',r.course,'period',r.period,'current',r.current)) FILTER(WHERE r.id IS NOT NULL),'[]'::jsonb) AS relationships
 FROM people p LEFT JOIN person_relationships r ON r.person_id=p.id AND r.unit_id=ANY($1::uuid[])
 WHERE p.archived_at IS NULL AND EXISTS(SELECT 1 FROM person_relationships r2 WHERE r2.person_id=p.id AND r2.unit_id=ANY($1::uuid[]))
 GROUP BY p.id ORDER BY p.id LIMIT 10001`,
    [filters.unitIds?.length ? filters.unitIds : [defaultUnit]],
  );
  if (rows.length > 10000)
    throw badRequest(
      "Refine a seleção: a prévia suporta até 10.000 pessoas por consulta.",
    );
  const stats = {
    matched: 0,
    missingEmail: 0,
    invalidEmail: 0,
    noConsent: 0,
    duplicates: 0,
  };
  const eligible = new Map();
  for (const p of rows) {
    if (filters.recipientIds && !filters.recipientIds.includes(p.id)) continue;
    const fits = p.relationships.some((r) => {
      const group =
        !filters.audiences.length ||
        filters.audiences.some((g) =>
          g === "alumni"
            ? r.stage === "Egresso"
            : r.current &&
              r.type ===
                {
                  students: "Discente",
                  teachers: "Docente",
                  staff: "Servidor",
                }[g],
        );
      return (
        group &&
        (!filters.courses.length || filters.courses.includes(r.course)) &&
        (!filters.minPeriod || r.period >= filters.minPeriod) &&
        (!filters.maxPeriod || (r.period && r.period <= filters.maxPeriod))
      );
    });
    if (!fits) continue;
    stats.matched++;
    const emails =
      p.journey_stage === "Egresso"
        ? [p.personal_email]
        : [p.institutional_email, p.personal_email];
    if (!emails.some((v) => v?.trim())) {
      stats.missingEmail++;
      continue;
    }
    const destination = emails.find(validEmail)?.toLowerCase();
    if (!destination) {
      stats.invalidEmail++;
      continue;
    }
    if (!p.communication_consent) {
      stats.noConsent++;
      continue;
    }
    if (eligible.has(destination)) {
      stats.duplicates++;
      continue;
    }
    eligible.set(destination, { id: p.id, name: p.name, destination });
  }
  const items = [...eligible.values()].sort((a, b) =>
    a.destination.localeCompare(b.destination),
  );
  const fingerprint = createHash("sha256")
    .update(JSON.stringify(items.map((p) => [p.id, p.destination])))
    .digest("hex");
  return {
    items: items.slice(0, limit),
    total: items.length,
    stats,
    fingerprint,
  };
}
