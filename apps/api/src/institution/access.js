import { pool } from "@crm/database";
import { badRequest, HttpError, notFound } from "../http-error.js";
import { uuid } from "../campaigns/rules.js";

export const defaultUnit = "00000000-0000-0000-0000-000000000001";
export function validId(value, label = "Registro") {
  if (typeof value !== "string" || !uuid.test(value))
    throw badRequest(`${label} inválido.`);
  return value;
}
export async function canAccess(db, user, unitId) {
  const { rows } = await db.query(
    `SELECT 1 FROM institution_units u WHERE id=$1 AND (is_default OR $2::boolean OR EXISTS(SELECT 1 FROM unit_access a WHERE a.unit_id=u.id AND a.user_id=$3))`,
    [unitId, user.role === "admin", user.id],
  );
  return rows.length > 0;
}
export async function requireUnit(request, value, db = pool) {
  const unitId = validId(value || defaultUnit, "Unidade");
  if (!(await canAccess(db, request.user, unitId)))
    throw new HttpError(
      403,
      "forbidden",
      "Você não tem acesso a esta unidade.",
    );
  return unitId;
}
export async function personExists(db, id) {
  validId(id, "Pessoa");
  const {
    rows: [p],
  } = await db.query(
    "SELECT * FROM people WHERE id=$1 AND archived_at IS NULL",
    [id],
  );
  if (!p) throw notFound("Pessoa não encontrada.");
  return p;
}
export async function ownerFor(db, ownerId, unitId) {
  validId(ownerId, "Responsável");
  const {
    rows: [user],
  } = await db.query(
    "SELECT id,role,name FROM users WHERE id=$1 AND status='active' AND role IN ('admin','manager')",
    [ownerId],
  );
  if (!user || !(await canAccess(db, user, unitId)))
    throw badRequest(
      "Escolha um responsável ativo com acesso à unidade de destino.",
    );
  return user;
}
export function text(value, max = 200, required = true) {
  if (value === undefined && !required) return "";
  if (
    typeof value !== "string" ||
    value.trim().length > max ||
    (required && !value.trim())
  )
    throw badRequest("Revise os campos obrigatórios e seus tamanhos.");
  return value.trim();
}
export function ids(value = []) {
  if (!Array.isArray(value) || value.length > 5000)
    throw badRequest("Seleção inválida.");
  return [...new Set(value.map((id) => validId(id)))];
}
