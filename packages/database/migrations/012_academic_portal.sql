CREATE TABLE central_topics(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),unit_id uuid NOT NULL REFERENCES institution_units(id),name text NOT NULL,UNIQUE(unit_id,name));
ALTER TABLE tickets ADD COLUMN topic_id uuid REFERENCES central_topics(id);
CREATE TABLE service_articles(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),unit_id uuid NOT NULL REFERENCES institution_units(id),
 title text NOT NULL,body text NOT NULL,category text NOT NULL DEFAULT '',sector text NOT NULL DEFAULT '',
 official_url text NOT NULL DEFAULT '',status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived')),
 source_ticket_id uuid REFERENCES tickets(id),created_by uuid NOT NULL REFERENCES users(id),
 reviewed_at timestamptz,updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE campaign_publications(
 campaign_id uuid PRIMARY KEY REFERENCES campaigns(id),is_public boolean NOT NULL DEFAULT false,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived')),
 topic text NOT NULL DEFAULT '',course text NOT NULL DEFAULT '',event_at timestamptz,
 public_title text NOT NULL,public_body text NOT NULL,published_at timestamptz,updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE service_slots(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),unit_id uuid NOT NULL REFERENCES institution_units(id),
 service text NOT NULL,sector text NOT NULL,starts_at timestamptz NOT NULL,ends_at timestamptz NOT NULL,
 capacity integer NOT NULL CHECK(capacity BETWEEN 1 AND 100),published boolean NOT NULL DEFAULT false,
 created_by uuid NOT NULL REFERENCES users(id),CHECK(ends_at>starts_at)
);
CREATE TABLE service_bookings(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),slot_id uuid NOT NULL REFERENCES service_slots(id),
 name text NOT NULL,email text NOT NULL,ticket_id uuid REFERENCES tickets(id),access_hash text NOT NULL UNIQUE,
 request_id uuid NOT NULL UNIQUE,status text NOT NULL DEFAULT 'confirmed' CHECK(status IN ('confirmed','cancelled')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_active_booking_per_email ON service_bookings(slot_id,lower(email)) WHERE status='confirmed';
ALTER TABLE mail_queue ADD COLUMN booking_id uuid REFERENCES service_bookings(id);
CREATE TABLE academic_polls(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),unit_id uuid NOT NULL REFERENCES institution_units(id),
 title text NOT NULL,question text NOT NULL,options jsonb NOT NULL,status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','closed')),
 event_id uuid REFERENCES calendar_events(id),ticket_id uuid REFERENCES tickets(id),
 created_by uuid NOT NULL REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE academic_poll_votes(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),poll_id uuid NOT NULL REFERENCES academic_polls(id),
 voter_hash text NOT NULL,choice integer NOT NULL CHECK(choice>=0),comment text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(poll_id,voter_hash)
);
CREATE INDEX tickets_thermometer ON tickets(unit_id,created_at,category,topic_id);
