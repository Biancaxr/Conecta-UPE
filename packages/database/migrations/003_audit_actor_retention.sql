ALTER TABLE audit_log DROP CONSTRAINT audit_log_actor_id_fkey;
ALTER TABLE audit_log
  ADD CONSTRAINT audit_log_actor_id_fkey
  FOREIGN KEY(actor_id) REFERENCES users(id) ON DELETE RESTRICT;

COMMENT ON COLUMN audit_log.actor_id IS 'Identity is retained; users referenced by audit records must be deactivated, never deleted.';
