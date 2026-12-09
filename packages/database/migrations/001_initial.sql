CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  password_hash text,
  department text NOT NULL DEFAULT '',
  position text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  role text NOT NULL CHECK (role IN ('admin','manager','viewer')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_email_normalized CHECK (email=lower(trim(email)))
);
CREATE UNIQUE INDEX users_email_unique ON users(email);

CREATE TABLE people (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  relationship_type text NOT NULL,
  journey_stage text NOT NULL,
  course_or_department text NOT NULL DEFAULT '',
  academic_period integer CHECK (academic_period BETWEEN 1 AND 20),
  institutional_email text,
  personal_email text,
  phone text,
  birth_date date,
  joined_at date,
  employment_status text,
  notes text NOT NULL DEFAULT '',
  communication_consent boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  CONSTRAINT people_has_email CHECK (institutional_email IS NOT NULL OR personal_email IS NOT NULL)
);
CREATE INDEX people_name_search ON people(lower(name));
CREATE INDEX people_active_stage ON people(journey_stage) WHERE archived_at IS NULL;
CREATE UNIQUE INDEX people_institutional_email_unique ON people(lower(institutional_email)) WHERE institutional_email IS NOT NULL AND archived_at IS NULL;
CREATE UNIQUE INDEX people_personal_email_unique ON people(lower(personal_email)) WHERE personal_email IS NOT NULL AND archived_at IS NULL;

CREATE TABLE tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  person_id uuid REFERENCES people(id) ON DELETE SET NULL,
  owner_id uuid REFERENCES users(id) ON DELETE SET NULL,
  owner_label text NOT NULL DEFAULT '',
  due_date date,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high')),
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','in_progress','completed','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz
);
CREATE INDEX tasks_open_due_date ON tasks(due_date) WHERE status IN ('todo','in_progress') AND archived_at IS NULL;

CREATE TABLE campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  template_key text NOT NULL DEFAULT 'general',
  subject text NOT NULL,
  body text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('email','whatsapp')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','processing','completed','cancelled','failed')),
  filters jsonb NOT NULL DEFAULT '{}'::jsonb,
  scheduled_at timestamptz,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz
);
CREATE INDEX campaigns_scheduled ON campaigns(scheduled_at) WHERE status='scheduled';

CREATE TABLE campaign_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  person_id uuid REFERENCES people(id) ON DELETE SET NULL,
  destination text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','sent','delivered','failed','skipped')),
  provider_message_id text,
  last_error text,
  sent_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(campaign_id,destination)
);
CREATE INDEX campaign_recipients_pending ON campaign_recipients(campaign_id,status);

CREATE TABLE calendar_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  event_date date NOT NULL,
  start_time time,
  end_time time,
  category text NOT NULL,
  owner_id uuid REFERENCES users(id) ON DELETE SET NULL,
  owner_label text NOT NULL DEFAULT '',
  person_id uuid REFERENCES people(id) ON DELETE SET NULL,
  location text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  CONSTRAINT calendar_event_time_order CHECK (end_time IS NULL OR (start_time IS NOT NULL AND end_time>start_time))
);
CREATE INDEX calendar_events_date ON calendar_events(event_date) WHERE archived_at IS NULL;

CREATE TABLE tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  requester text NOT NULL,
  category text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','resolved','cancelled')),
  answer text NOT NULL DEFAULT '',
  assigned_to uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  CONSTRAINT resolved_ticket_has_answer CHECK (status<>'resolved' OR length(trim(answer))>0)
);

CREATE TABLE notices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  audience text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  actor_label text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  request_id text,
  source_ip inet
);
CREATE INDEX audit_log_entity ON audit_log(entity_type,entity_id,occurred_at DESC);
CREATE INDEX audit_log_occurred_at ON audit_log(occurred_at DESC);

CREATE FUNCTION protect_audit_log() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only';
END;
$$;
CREATE TRIGGER audit_log_append_only
BEFORE UPDATE OR DELETE ON audit_log
FOR EACH ROW EXECUTE FUNCTION protect_audit_log();

CREATE TABLE jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','completed','failed','cancelled')),
  priority integer NOT NULL DEFAULT 0,
  run_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts>=0),
  max_attempts integer NOT NULL DEFAULT 5 CHECK (max_attempts>0),
  locked_at timestamptz,
  locked_by text,
  completed_at timestamptz,
  last_error text,
  idempotency_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX jobs_claimable ON jobs(priority DESC,run_at,created_at) WHERE status='pending';
CREATE INDEX jobs_stale ON jobs(locked_at) WHERE status='running';

INSERT INTO settings(key,value) VALUES
  ('institution','{"name":"Universidade de Pernambuco","team":"Gestão de Relacionamento"}'::jsonb)
ON CONFLICT (key) DO NOTHING;

INSERT INTO jobs(type,payload,idempotency_key)
VALUES ('system.noop','{"reason":"installation-check"}'::jsonb,'system.noop.initial')
ON CONFLICT (idempotency_key) DO NOTHING;
