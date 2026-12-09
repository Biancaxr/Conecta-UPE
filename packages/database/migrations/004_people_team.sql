-- Fase 2 do piloto: pessoas e equipe na API.

-- Busca sem acentos e sem diferenciar maiúsculas, sem depender da extensão unaccent.
CREATE FUNCTION conecta_normalize(value text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE RETURNS NULL ON NULL INPUT AS $$
  SELECT lower(translate(value,
    'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
    'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn'))
$$;

CREATE INDEX people_search ON people(conecta_normalize(name)) WHERE archived_at IS NULL;

-- Histórico do vínculo de cada pessoa (no app atual, o campo history de cada cadastro).
CREATE TABLE person_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  person_id uuid NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  text text NOT NULL,
  actor_id uuid REFERENCES users(id) ON DELETE RESTRICT,
  actor_label text NOT NULL
);
CREATE INDEX person_history_person ON person_history(person_id, occurred_at);

-- Senha temporária definida pelo administrador: troca obrigatória no próximo acesso (sem e-mail).
ALTER TABLE users ADD COLUMN must_change_password boolean NOT NULL DEFAULT false;
