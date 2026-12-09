-- Evolução aditiva: o diretório de pessoas e os processos anteriores continuam institucionais.
CREATE TABLE institution_units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE,
  is_default boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX institution_one_default ON institution_units(is_default) WHERE is_default;
INSERT INTO institution_units(id,name,is_default)
VALUES('00000000-0000-0000-0000-000000000001',COALESCE((SELECT value->>'name' FROM settings WHERE key='institution'),'Universidade de Pernambuco'),true);
CREATE TABLE unit_access (
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  unit_id uuid REFERENCES institution_units(id) ON DELETE CASCADE, PRIMARY KEY(user_id,unit_id)
);
CREATE TABLE academic_courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), unit_id uuid NOT NULL REFERENCES institution_units(id),
  name text NOT NULL, UNIQUE(unit_id,name)
);
INSERT INTO academic_courses(unit_id,name)
SELECT '00000000-0000-0000-0000-000000000001',course_or_department FROM people WHERE course_or_department<>'' GROUP BY course_or_department;

CREATE TABLE extension_partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), unit_id uuid NOT NULL REFERENCES institution_units(id),
  name text NOT NULL, kind text NOT NULL DEFAULT 'Organização parceira', city text NOT NULL DEFAULT '',
  UNIQUE(unit_id,name)
);
CREATE TABLE extension_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), unit_id uuid NOT NULL REFERENCES institution_units(id),
  title text NOT NULL, description text NOT NULL DEFAULT '', course text NOT NULL DEFAULT '',
  owner_id uuid REFERENCES users(id), status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE project_units (
  project_id uuid REFERENCES extension_projects(id) ON DELETE CASCADE,
  unit_id uuid REFERENCES institution_units(id), PRIMARY KEY(project_id,unit_id)
);
CREATE TABLE project_partners (
  project_id uuid REFERENCES extension_projects(id) ON DELETE CASCADE,
  partner_id uuid REFERENCES extension_partners(id), PRIMARY KEY(project_id,partner_id)
);
CREATE TABLE project_events (
  project_id uuid REFERENCES extension_projects(id) ON DELETE CASCADE,
  event_id uuid REFERENCES calendar_events(id), PRIMARY KEY(project_id,event_id)
);
CREATE TABLE project_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES extension_projects(id),
  person_id uuid NOT NULL REFERENCES people(id), status text NOT NULL CHECK(status IN ('invited','confirmed','completed')),
  updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(project_id,person_id)
);

CREATE TABLE person_relationships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), person_id uuid NOT NULL REFERENCES people(id),
  unit_id uuid NOT NULL REFERENCES institution_units(id), type text NOT NULL, stage text NOT NULL,
  course text NOT NULL DEFAULT '', period integer CHECK(period BETWEEN 1 AND 20),
  started_on date, ended_on date, current boolean NOT NULL DEFAULT true,
  primary_current boolean NOT NULL DEFAULT false, project_id uuid REFERENCES extension_projects(id),
  created_at timestamptz NOT NULL DEFAULT now(), CHECK(ended_on IS NULL OR started_on IS NULL OR ended_on>=started_on)
);
CREATE UNIQUE INDEX person_primary_relationship ON person_relationships(person_id) WHERE primary_current;
CREATE UNIQUE INDEX person_project_relationship ON person_relationships(person_id,project_id) WHERE project_id IS NOT NULL;
CREATE INDEX person_relationships_person ON person_relationships(person_id);
INSERT INTO person_relationships(person_id,unit_id,type,stage,course,period,started_on,current,primary_current)
SELECT id,'00000000-0000-0000-0000-000000000001',relationship_type,journey_stage,course_or_department,academic_period,joined_at,journey_stage<>'Egresso',true FROM people;
CREATE FUNCTION sync_primary_relationship() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' OR (OLD.relationship_type,OLD.journey_stage,OLD.course_or_department) IS DISTINCT FROM (NEW.relationship_type,NEW.journey_stage,NEW.course_or_department) THEN
    UPDATE person_relationships SET primary_current=false,current=false,ended_on=COALESCE(ended_on,CURRENT_DATE) WHERE person_id=NEW.id AND primary_current;
    INSERT INTO person_relationships(person_id,unit_id,type,stage,course,period,started_on,current,primary_current)
    VALUES(NEW.id,'00000000-0000-0000-0000-000000000001',NEW.relationship_type,NEW.journey_stage,NEW.course_or_department,NEW.academic_period,NEW.joined_at,NEW.journey_stage<>'Egresso',true);
  ELSE
    UPDATE person_relationships SET period=NEW.academic_period,started_on=NEW.joined_at WHERE person_id=NEW.id AND primary_current;
  END IF;
  IF NEW.course_or_department<>'' THEN
    INSERT INTO academic_courses(unit_id,name) VALUES('00000000-0000-0000-0000-000000000001',NEW.course_or_department) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER people_sync_primary AFTER INSERT OR UPDATE OF relationship_type,journey_stage,course_or_department,academic_period,joined_at ON people FOR EACH ROW EXECUTE FUNCTION sync_primary_relationship();

CREATE TABLE person_interactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), person_id uuid NOT NULL REFERENCES people(id),
  unit_id uuid NOT NULL REFERENCES institution_units(id), author_id uuid NOT NULL REFERENCES users(id),
  kind text NOT NULL, body text NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX interactions_person_unit ON person_interactions(person_id,unit_id,occurred_at DESC);
CREATE TABLE person_handoffs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), person_id uuid NOT NULL REFERENCES people(id),
  source_unit_id uuid NOT NULL REFERENCES institution_units(id), target_unit_id uuid NOT NULL REFERENCES institution_units(id),
  owner_id uuid NOT NULL REFERENCES users(id), created_by uuid NOT NULL REFERENCES users(id),
  reason text NOT NULL, due_on date NOT NULL, status text NOT NULL DEFAULT 'awaiting' CHECK(status IN ('awaiting','in_progress','closed')),
  response text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE handoff_history (
  handoff_id uuid REFERENCES person_handoffs(id), interaction_id uuid REFERENCES person_interactions(id), PRIMARY KEY(handoff_id,interaction_id)
);
CREATE TABLE handoff_updates (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, handoff_id uuid NOT NULL REFERENCES person_handoffs(id),
  actor_id uuid NOT NULL REFERENCES users(id), status text NOT NULL, response text NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audience_segments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), unit_id uuid NOT NULL REFERENCES institution_units(id),
  name text NOT NULL, criteria jsonb NOT NULL DEFAULT '{}',created_by uuid NOT NULL REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE academic_opportunities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), unit_id uuid NOT NULL REFERENCES institution_units(id),
  title text NOT NULL, kind text NOT NULL CHECK(kind IN ('Bolsa','Monitoria','Estágio','Extensão')),
  description text NOT NULL DEFAULT '', due_on date NOT NULL, criteria jsonb NOT NULL DEFAULT '{}',
  owner_id uuid REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE campaigns ADD COLUMN unit_id uuid REFERENCES institution_units(id);
ALTER TABLE campaigns ADD COLUMN opportunity_id uuid REFERENCES academic_opportunities(id);
ALTER TABLE campaigns ADD COLUMN segment_id uuid REFERENCES audience_segments(id);
CREATE TABLE radar_deadlines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), unit_id uuid NOT NULL REFERENCES institution_units(id),
  title text NOT NULL, kind text NOT NULL CHECK(kind IN ('Matrícula','Edital','Extensão','Evento')),
  due_on date NOT NULL, description text NOT NULL DEFAULT '', owner_id uuid REFERENCES users(id),
  segment_id uuid REFERENCES audience_segments(id),created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE deadline_people (deadline_id uuid REFERENCES radar_deadlines(id),person_id uuid REFERENCES people(id),PRIMARY KEY(deadline_id,person_id));
CREATE TABLE deadline_tasks (deadline_id uuid REFERENCES radar_deadlines(id),task_id uuid REFERENCES tasks(id),PRIMARY KEY(deadline_id,task_id));
CREATE TABLE deadline_campaigns (deadline_id uuid REFERENCES radar_deadlines(id),campaign_id uuid REFERENCES campaigns(id),PRIMARY KEY(deadline_id,campaign_id));
CREATE TABLE deadline_projects (deadline_id uuid REFERENCES radar_deadlines(id),project_id uuid REFERENCES extension_projects(id),PRIMARY KEY(deadline_id,project_id));

CREATE TABLE crm_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),unit_id uuid NOT NULL REFERENCES institution_units(id),
  type text NOT NULL,source_key text NOT NULL UNIQUE,payload jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE institution_automation_rules (
  unit_id uuid REFERENCES institution_units(id), code text NOT NULL CHECK(code IN ('participation_relationship','overdue_followup')),
  enabled boolean NOT NULL DEFAULT false,PRIMARY KEY(unit_id,code)
);
INSERT INTO institution_automation_rules(unit_id,code) VALUES
('00000000-0000-0000-0000-000000000001','participation_relationship'),('00000000-0000-0000-0000-000000000001','overdue_followup');
CREATE TABLE institution_automation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),event_id uuid NOT NULL REFERENCES crm_events(id),
  code text NOT NULL,outcome text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(event_id,code)
);
ALTER TABLE tasks ADD COLUMN automation_event_id uuid UNIQUE REFERENCES crm_events(id);
INSERT INTO jobs(type,payload,idempotency_key) VALUES('institution.scan','{}','institution.scan.initial') ON CONFLICT DO NOTHING;
