ALTER TABLE campaigns ADD COLUMN approved_by uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE campaigns ADD COLUMN approved_at timestamptz;
ALTER TABLE campaign_recipients ADD COLUMN person_name text NOT NULL DEFAULT '';
ALTER TABLE campaign_recipients ADD COLUMN subject text NOT NULL DEFAULT '';
ALTER TABLE campaign_recipients ADD COLUMN body text NOT NULL DEFAULT '';
ALTER TABLE campaign_recipients DROP CONSTRAINT campaign_recipients_status_check;
ALTER TABLE campaign_recipients ADD CONSTRAINT campaign_recipients_status_check
  CHECK (status IN ('pending','processing','generated','sent','delivered','failed','skipped'));

-- Caixa de saída interna: generated não significa enviado nem entregue.
CREATE TABLE message_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL UNIQUE REFERENCES campaign_recipients(id),
  campaign_id uuid NOT NULL REFERENCES campaigns(id),
  destination text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX message_outbox_campaign ON message_outbox(campaign_id,created_at,id);
