-- Cada reserva recebe uma identidade própria, inclusive quando WORKER_ID é reutilizado.
ALTER TABLE jobs ADD COLUMN lock_token uuid;
