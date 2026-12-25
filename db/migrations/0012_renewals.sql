CREATE SEQUENCE "public"."exemption_number" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "membership_renewal" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"term_id" uuid NOT NULL,
	"from_status" text NOT NULL,
	"settled_minor" bigint NOT NULL,
	"exempted_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"renewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "membership_renewal_invoice_id_unique" UNIQUE("invoice_id"),
	CONSTRAINT "membership_renewal_term_id_unique" UNIQUE("term_id"),
	CONSTRAINT "membership_renewal_from" CHECK ("membership_renewal"."from_status" in ('active', 'lapsed')),
	CONSTRAINT "membership_renewal_settled" CHECK ("membership_renewal"."settled_minor" >= 0 and "membership_renewal"."exempted_minor" >= 0 and "membership_renewal"."settled_minor" + "membership_renewal"."exempted_minor" > 0)
);
--> statement-breakpoint
CREATE TABLE "renewal_cycle" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"renewal_year" integer NOT NULL,
	"version" integer NOT NULL,
	"fee_schedule_id" uuid NOT NULL,
	"opens_on" date NOT NULL,
	"grace_ends_on" date NOT NULL,
	"remind_on" date[] NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"drafted_by" text NOT NULL,
	"approval_request_id" uuid,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "renewal_cycle_approval_request_id_unique" UNIQUE("approval_request_id"),
	CONSTRAINT "renewal_cycle_version" UNIQUE("renewal_year","version"),
	CONSTRAINT "renewal_cycle_status" CHECK ("renewal_cycle"."status" in ('draft', 'approved', 'retired')),
	CONSTRAINT "renewal_cycle_dates" CHECK ("renewal_cycle"."grace_ends_on" >= "renewal_cycle"."opens_on"),
	CONSTRAINT "renewal_cycle_reminders" CHECK (cardinality("renewal_cycle"."remind_on") <= 12 and "renewal_cycle"."opens_on" <= all ("renewal_cycle"."remind_on") and "renewal_cycle"."grace_ends_on" >= all ("renewal_cycle"."remind_on")),
	CONSTRAINT "renewal_cycle_approved" CHECK (("renewal_cycle"."status" = 'draft') = ("renewal_cycle"."approved_at" is null))
);
--> statement-breakpoint
ALTER TABLE "approval_request" DROP CONSTRAINT "approval_request_kind";--> statement-breakpoint
ALTER TABLE "membership_renewal" ADD CONSTRAINT "membership_renewal_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_renewal" ADD CONSTRAINT "membership_renewal_term_id_membership_term_id_fk" FOREIGN KEY ("term_id") REFERENCES "public"."membership_term"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_renewal" ADD CONSTRAINT "membership_renewal_invoice_fk" FOREIGN KEY ("invoice_id","currency") REFERENCES "public"."invoice"("id","currency") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "renewal_cycle" ADD CONSTRAINT "renewal_cycle_fee_schedule_id_fee_schedule_id_fk" FOREIGN KEY ("fee_schedule_id") REFERENCES "public"."fee_schedule"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "renewal_cycle" ADD CONSTRAINT "renewal_cycle_drafted_by_user_id_fk" FOREIGN KEY ("drafted_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "renewal_cycle" ADD CONSTRAINT "renewal_cycle_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "membership_renewal_member_idx" ON "membership_renewal" USING btree ("member_id");--> statement-breakpoint
CREATE UNIQUE INDEX "renewal_cycle_one_approved" ON "renewal_cycle" USING btree ("renewal_year") WHERE "renewal_cycle"."status" = 'approved';--> statement-breakpoint
ALTER TABLE "approval_request" ADD CONSTRAINT "approval_request_kind" CHECK ("approval_request"."kind" in ('fee_schedule', 'payment_match', 'adjustment', 'event_publication', 'certificate_release', 'minutes', 'access_change', 'member_change', 'renewal_cycle'));--> statement-breakpoint

-- Hand-written rules. They use the shared functions from migration 0003.

-- Where each member stands in each approved cycle ------------------------------------------------

-- Lists, reminders, lapsing and the checks below all read this, so they cannot disagree. "on_hold" says that the
-- ICF Global evidence is not clear enough to choose a tier. It must match readEvidence in the finance module.
CREATE VIEW "renewal_status" AS
SELECT c.id AS cycle_id, c.renewal_year, c.opens_on, c.grace_ends_on,
  m.id AS member_id, m.chapter_status,
  CASE WHEN f.status = 'valid' AND f.valid_until < d.today THEN 'expired' ELSE f.status END AS global_status,
  h.on_hold,
  EXISTS (SELECT 1 FROM membership_term t WHERE t.member_id = m.id
    AND d.today BETWEEN t.starts_on AND coalesce(t.ended_early_on, t.ends_on)) AS in_term_today,
  i.id AS invoice_id, i.reference, i.due_on, b.billing_status,
  CASE
    WHEN EXISTS (SELECT 1 FROM membership_term t WHERE t.member_id = m.id
      AND daterange(t.starts_on, coalesce(t.ended_early_on, t.ends_on), '[]')
        && daterange(s.term_starts_on, s.term_ends_on, '[]')) THEN 'renewed'
    WHEN b.billing_status IS NULL AND h.on_hold THEN 'on_hold'
    WHEN b.billing_status IS NULL THEN 'not_started'
    WHEN b.billing_status IN ('due', 'part_paid') THEN b.billing_status
    ELSE 'settled'
  END AS state
FROM renewal_cycle c
JOIN fee_schedule s ON s.id = c.fee_schedule_id
CROSS JOIN (SELECT (now() AT TIME ZONE 'Africa/Lagos')::date AS today) d
CROSS JOIN member m
LEFT JOIN LATERAL (
  SELECT g.status, g.valid_until FROM global_status_check g WHERE g.member_id = m.id ORDER BY g.recorded_at DESC LIMIT 1
) f ON true
CROSS JOIN LATERAL (
  SELECT CASE
    WHEN f.status IS NOT NULL THEN f.status IN ('claimed', 'unclear')
      OR (f.status = 'valid' AND (f.valid_until IS NULL OR f.valid_until < d.today))
    ELSE EXISTS (SELECT 1 FROM affiliation_claim a WHERE a.member_id = m.id AND a.global_id IS NOT NULL)
      OR coalesce((SELECT (SELECT v.answers ->> 'globalMember' FROM application_version v
          WHERE v.application_id = p.id ORDER BY v.version DESC LIMIT 1)
        FROM application p WHERE p.member_id = m.id AND p.status = 'approved' LIMIT 1), '') <> 'no'
  END AS on_hold
) h
LEFT JOIN invoice i ON i.member_id = m.id AND i.renewal_year = c.renewal_year AND i.status = 'issued'
LEFT JOIN invoice_balance b ON b.invoice_id = i.id
WHERE c.status = 'approved'
  AND NOT EXISTS (SELECT 1 FROM member_merge g WHERE g.duplicate_member_id = m.id);--> statement-breakpoint

-- Renewal cycles ---------------------------------------------------------------------------------

CREATE FUNCTION check_renewal_cycle() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  open_columns text[];
  schedule fee_schedule;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' OR NEW.approval_request_id IS NOT NULL THEN
      PERFORM refuse('a new renewal cycle starts as a draft without an approval request');
    END IF;
    RETURN NEW;
  END IF;
  open_columns := CASE
    WHEN OLD.status = 'draft' AND NEW.status = 'draft' AND OLD.approval_request_id IS NULL
      THEN ARRAY['approval_request_id', 'fee_schedule_id', 'opens_on', 'grace_ends_on', 'remind_on']
    WHEN OLD.status = 'draft' AND NEW.status = 'draft' THEN ARRAY['approval_request_id']
    WHEN OLD.status = 'draft' AND NEW.status = 'approved' THEN ARRAY['status', 'approved_at']
    WHEN OLD.status = 'approved' AND NEW.status = 'retired' THEN ARRAY['status']
    ELSE ARRAY[]::text[]
  END;
  IF to_jsonb(OLD) - open_columns IS DISTINCT FROM to_jsonb(NEW) - open_columns THEN
    PERFORM refuse('a renewal cycle cannot be changed once sent for approval');
  END IF;
  IF NEW.approval_request_id IS DISTINCT FROM OLD.approval_request_id THEN
    IF OLD.approval_request_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM approval_request r WHERE r.id = OLD.approval_request_id AND (r.withdrawn_at IS NOT NULL
        OR EXISTS (SELECT 1 FROM approval_decision d WHERE d.request_id = r.id AND d.decision = 'returned'))
    ) THEN
      PERFORM refuse('a renewal cycle waits until its request is returned or withdrawn');
    END IF;
    IF NEW.approval_request_id IS NOT NULL THEN
      PERFORM require_open_request(NEW.approval_request_id, 'renewal_cycle');
    END IF;
  END IF;
  IF OLD.status = 'draft' AND NEW.status = 'approved' THEN
    PERFORM require_approval(NEW.approval_request_id, 'renewal_cycle');
    IF EXISTS (SELECT 1 FROM approval_decision
      WHERE request_id = NEW.approval_request_id AND decided_by = NEW.drafted_by) THEN
      PERFORM refuse('a person cannot approve renewal dates they drafted');
    END IF;
    SELECT * INTO schedule FROM fee_schedule WHERE id = NEW.fee_schedule_id FOR SHARE;
    IF schedule.status <> 'approved' OR schedule.renewal_year IS DISTINCT FROM NEW.renewal_year
      OR NOT EXISTS (SELECT 1 FROM fee_rule WHERE schedule_id = schedule.id AND purpose = 'renewal') THEN
      PERFORM refuse('a renewal cycle needs approved renewal fees for the same year');
    END IF;
    IF schedule.due_on > NEW.grace_ends_on OR array_position(NEW.remind_on, NULL) IS NOT NULL THEN
      PERFORM refuse('the renewal dates do not agree');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER renewal_cycle_check BEFORE INSERT OR UPDATE ON renewal_cycle
  FOR EACH ROW EXECUTE FUNCTION check_renewal_cycle();--> statement-breakpoint
CREATE TRIGGER renewal_cycle_no_delete BEFORE DELETE ON renewal_cycle
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER renewal_cycle_no_truncate BEFORE TRUNCATE ON renewal_cycle
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint

-- A member may issue one kind of invoice: their own renewal dues, while an approved cycle is open. Runs after
-- invoice_check, which already refused any price or tier that does not follow the approved fees.
CREATE FUNCTION check_own_invoice() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF OLD.status = 'draft' AND NEW.status = 'issued'
    AND EXISTS (SELECT 1 FROM member WHERE id = NEW.member_id AND user_id = NEW.issued_by)
    AND NOT (
      EXISTS (SELECT 1 FROM invoice_line WHERE invoice_id = NEW.id AND purpose = 'renewal')
      AND EXISTS (SELECT 1 FROM renewal_cycle WHERE status = 'approved' AND fee_schedule_id = NEW.fee_schedule_id
        AND opens_on <= (now() AT TIME ZONE 'Africa/Lagos')::date)
    ) THEN
    PERFORM refuse('a person can only confirm their own renewal dues in an open cycle');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER invoice_own BEFORE UPDATE ON invoice
  FOR EACH ROW EXECUTE FUNCTION check_own_invoice();--> statement-breakpoint

-- Exemptions -------------------------------------------------------------------------------------

-- The person who benefits has no part in it, whatever roles they hold.
CREATE FUNCTION check_exemption_people() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NEW.kind = 'exemption' AND EXISTS (
    SELECT 1 FROM invoice i JOIN member m ON m.id = i.member_id
    WHERE i.id = NEW.invoice_id AND (
      m.user_id = (SELECT requested_by FROM approval_request WHERE id = NEW.approval_request_id)
      OR m.user_id IN (SELECT decided_by FROM approval_decision WHERE request_id = NEW.approval_request_id))
  ) THEN
    PERFORM refuse('a person cannot exempt themselves');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER adjustment_people BEFORE INSERT OR UPDATE ON adjustment
  FOR EACH ROW EXECUTE FUNCTION check_exemption_people();--> statement-breakpoint

-- Renewal proof ----------------------------------------------------------------------------------

CREATE TRIGGER membership_renewal_no_change BEFORE UPDATE OR DELETE ON membership_renewal
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER membership_renewal_no_truncate BEFORE TRUNCATE ON membership_renewal
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint

CREATE FUNCTION check_membership_renewal() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  person member;
  bill invoice;
  paid bigint;
  exempted bigint;
BEGIN
  SELECT * INTO person FROM member WHERE id = NEW.member_id FOR UPDATE;
  IF person.chapter_status NOT IN ('active', 'lapsed') OR person.chapter_status <> NEW.from_status THEN
    PERFORM refuse('only an active or lapsed member can renew');
  END IF;
  SELECT * INTO bill FROM invoice WHERE id = NEW.invoice_id FOR UPDATE;
  IF bill.status <> 'issued' OR bill.member_id <> NEW.member_id OR NOT EXISTS (
    SELECT 1 FROM invoice_line WHERE invoice_id = bill.id AND purpose = 'renewal'
  ) THEN
    PERFORM refuse('a renewal needs an issued renewal invoice of this member');
  END IF;
  SELECT coalesce(sum(amount_minor), 0) INTO paid FROM allocation WHERE invoice_id = bill.id;
  SELECT coalesce(sum(amount_minor), 0) INTO exempted FROM adjustment
    WHERE invoice_id = bill.id AND kind = 'exemption' AND posted_at IS NOT NULL;
  IF paid + exempted < bill.total_minor OR NEW.settled_minor <> paid OR NEW.exempted_minor <> exempted THEN
    PERFORM refuse('the renewal dues are not settled');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM membership_term WHERE id = NEW.term_id AND member_id = NEW.member_id AND tier_code = bill.tier_code
      AND starts_on = bill.term_starts_on AND ends_on = bill.term_ends_on AND ended_early_on IS NULL
  ) THEN
    PERFORM refuse('the term must be the one on the invoice');
  END IF;
  -- Links the proof to the status change of the same transaction.
  NEW.renewed_at := now();
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER membership_renewal_check BEFORE INSERT ON membership_renewal
  FOR EACH ROW EXECUTE FUNCTION check_membership_renewal();--> statement-breakpoint

CREATE FUNCTION check_renewal_done() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NEW.from_status = 'lapsed' AND (SELECT chapter_status FROM member WHERE id = NEW.member_id) = 'lapsed' THEN
    PERFORM refuse('the renewal of a lapsed member must change the Chapter status');
  END IF;
  RETURN NULL;
END;
$$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER membership_renewal_done AFTER INSERT ON membership_renewal DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_renewal_done();--> statement-breakpoint

-- Replaces the version of migration 0011: the same rule for activation, and now a proof for lapsing and returning.
CREATE OR REPLACE FUNCTION check_activation_proof() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  today date := (now() AT TIME ZONE 'Africa/Lagos')::date;
BEGIN
  IF NEW.from_status = 'pending' AND NEW.to_status = 'active'
    AND NOT EXISTS (SELECT 1 FROM membership_activation WHERE member_id = NEW.member_id) THEN
    PERFORM refuse('a pending member becomes active only through an activation');
  END IF;
  IF NEW.from_status = 'lapsed' AND NEW.to_status = 'active' AND NOT EXISTS (
    SELECT 1 FROM membership_renewal WHERE member_id = NEW.member_id AND from_status = 'lapsed' AND renewed_at = now()
  ) THEN
    PERFORM refuse('a lapsed member becomes active only through a renewal');
  END IF;
  IF NEW.from_status = 'active' AND NEW.to_status = 'lapsed' AND NOT EXISTS (
    SELECT 1 FROM renewal_status r WHERE r.member_id = NEW.member_id AND r.state = 'due' AND NOT r.on_hold
      AND NOT r.in_term_today AND r.grace_ends_on < today AND r.due_on < today
  ) THEN
    PERFORM refuse('a membership lapses only when its dues are unpaid after the approved days of grace');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

-- Reminders --------------------------------------------------------------------------------------

-- Cancels waiting reminders in the transaction that settles the dues, whatever code does it. The job that is already
-- queued then finds nothing to send. A reminder's target is "<member>:<year>".
CREATE FUNCTION cancel_renewal_reminders() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  UPDATE notification SET status = 'cancelled', settled_at = now(), last_error = 'not_needed'
  FROM invoice i JOIN invoice_balance b ON b.invoice_id = i.id
  WHERE i.id = NEW.invoice_id AND i.renewal_year IS NOT NULL AND b.balance_minor <= 0
    AND notification.kind = 'renewal.reminder' AND notification.status IN ('queued', 'held')
    AND notification.target_type = 'renewal' AND notification.target_id = i.member_id || ':' || i.renewal_year;
  RETURN NULL;
END;
$$;--> statement-breakpoint
CREATE TRIGGER allocation_cancels_reminders AFTER INSERT ON allocation
  FOR EACH ROW EXECUTE FUNCTION cancel_renewal_reminders();--> statement-breakpoint
CREATE TRIGGER adjustment_cancels_reminders AFTER UPDATE ON adjustment
  FOR EACH ROW WHEN (NEW.kind = 'exemption' AND NEW.posted_at IS NOT NULL)
  EXECUTE FUNCTION cancel_renewal_reminders();
