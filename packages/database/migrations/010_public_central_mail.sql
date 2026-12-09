CREATE TABLE central_categories(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL UNIQUE,active boolean NOT NULL DEFAULT true);
INSERT INTO central_categories(name) VALUES('Matrícula'),('Assistência Estudantil'),('Bolsas'),('Estágio'),('Extensão'),('Outros');
ALTER TABLE tickets ADD COLUMN unit_id uuid REFERENCES institution_units(id);
ALTER TABLE tickets ADD COLUMN reply_email text;
ALTER TABLE tickets ADD COLUMN message text NOT NULL DEFAULT '';
ALTER TABLE tickets ADD COLUMN course text NOT NULL DEFAULT '';
ALTER TABLE tickets ADD COLUMN protocol text UNIQUE;
ALTER TABLE tickets ADD COLUMN access_hash text UNIQUE;
ALTER TABLE tickets ADD COLUMN public_request_id uuid UNIQUE;
ALTER TABLE tickets ADD COLUMN request_hash text;
CREATE TABLE ticket_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),ticket_id uuid NOT NULL REFERENCES tickets(id),body text NOT NULL,author text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public_request_limits(key text PRIMARY KEY,attempts integer NOT NULL DEFAULT 1,expires_at timestamptz NOT NULL);
CREATE TABLE mail_queue(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),dedupe_key text NOT NULL UNIQUE,
 recipient_id uuid REFERENCES campaign_recipients(id),ticket_id uuid REFERENCES tickets(id),unit_id uuid REFERENCES institution_units(id),
 destination text NOT NULL,subject text NOT NULL,body text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','test','accepted','transient','failed','unknown','skipped')),
 attempts integer NOT NULL DEFAULT 0,provider_id text,error text NOT NULL DEFAULT '',processing_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mail_queue_ticket ON mail_queue(ticket_id);
CREATE TABLE mail_events(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,mail_id uuid NOT NULL REFERENCES mail_queue(id),status text NOT NULL,detail text NOT NULL DEFAULT '',created_at timestamptz NOT NULL DEFAULT now());
