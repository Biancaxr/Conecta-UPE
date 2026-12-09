-- Cenários de apresentação isolados por operador. Nenhum registro representa entrega externa.
CREATE TABLE presentation_scenarios (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  state jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
