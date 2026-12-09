CREATE TABLE user_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  user_agent text NOT NULL DEFAULT '',
  ip_address text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE INDEX user_sessions_active_user ON user_sessions(user_id,expires_at) WHERE revoked_at IS NULL;
CREATE INDEX user_sessions_expiration ON user_sessions(expires_at) WHERE revoked_at IS NULL;

CREATE TABLE auth_login_attempts (
  key text PRIMARY KEY,
  attempts integer NOT NULL DEFAULT 0,
  window_started timestamptz NOT NULL DEFAULT now(),
  blocked_until timestamptz
);
CREATE INDEX auth_login_attempts_cleanup ON auth_login_attempts(window_started);

INSERT INTO jobs(type,payload,run_at,idempotency_key)
VALUES ('auth.cleanup','{}'::jsonb,now()+interval '1 day','auth.cleanup.initial')
ON CONFLICT (idempotency_key) DO NOTHING;
