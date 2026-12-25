CREATE SEQUENCE "public"."invoice_number" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "membership_activation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"term_id" uuid NOT NULL,
	"global_status_check_id" uuid,
	"settled_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"activated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "membership_activation_member_id_unique" UNIQUE("member_id"),
	CONSTRAINT "membership_activation_invoice_id_unique" UNIQUE("invoice_id"),
	CONSTRAINT "membership_activation_application_id_unique" UNIQUE("application_id"),
	CONSTRAINT "membership_activation_term_id_unique" UNIQUE("term_id"),
	CONSTRAINT "membership_activation_settled" CHECK ("membership_activation"."settled_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "fee_rule" ADD COLUMN "tier_code" text;--> statement-breakpoint
ALTER TABLE "fee_rule" ADD COLUMN "tier_name" text;--> statement-breakpoint
ALTER TABLE "fee_rule" ADD COLUMN "global_statuses" text[];--> statement-breakpoint
ALTER TABLE "fee_schedule" ADD COLUMN "renewal_year" integer;--> statement-breakpoint
ALTER TABLE "fee_schedule" ADD COLUMN "term_starts_on" date;--> statement-breakpoint
ALTER TABLE "fee_schedule" ADD COLUMN "term_ends_on" date;--> statement-breakpoint
ALTER TABLE "fee_schedule" ADD COLUMN "due_on" date;--> statement-breakpoint
ALTER TABLE "fee_schedule" ADD COLUMN "due_days" integer;--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN "beneficiary_name" text;--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN "beneficiary_chapter_id" text;--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN "payer_name" text;--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN "renewal_year" integer;--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN "tier_code" text;--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN "tier_name" text;--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN "global_status" text;--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN "global_status_check_id" uuid;--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN "application_id" uuid;--> statement-breakpoint
ALTER TABLE "membership_activation" ADD CONSTRAINT "membership_activation_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_activation" ADD CONSTRAINT "membership_activation_application_id_application_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."application"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_activation" ADD CONSTRAINT "membership_activation_term_id_membership_term_id_fk" FOREIGN KEY ("term_id") REFERENCES "public"."membership_term"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_activation" ADD CONSTRAINT "membership_activation_global_status_check_id_global_status_check_id_fk" FOREIGN KEY ("global_status_check_id") REFERENCES "public"."global_status_check"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_activation" ADD CONSTRAINT "membership_activation_invoice_fk" FOREIGN KEY ("invoice_id","currency") REFERENCES "public"."invoice"("id","currency") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_global_status_check_id_global_status_check_id_fk" FOREIGN KEY ("global_status_check_id") REFERENCES "public"."global_status_check"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_application_id_application_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."application"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "invoice_one_dues" ON "invoice" USING btree ("member_id","renewal_year") WHERE "invoice"."status" = 'issued' and "invoice"."renewal_year" is not null;--> statement-breakpoint
ALTER TABLE "fee_rule" ADD CONSTRAINT "fee_rule_global_statuses" CHECK ("fee_rule"."global_statuses" <@ array['not_claimed', 'valid', 'expired']::text[]);--> statement-breakpoint
ALTER TABLE "fee_schedule" ADD CONSTRAINT "fee_schedule_year" CHECK ("fee_schedule"."renewal_year" between 2000 and 2200);--> statement-breakpoint
ALTER TABLE "fee_schedule" ADD CONSTRAINT "fee_schedule_term" CHECK ("fee_schedule"."term_ends_on" >= "fee_schedule"."term_starts_on");--> statement-breakpoint
ALTER TABLE "fee_schedule" ADD CONSTRAINT "fee_schedule_due" CHECK (num_nonnulls("fee_schedule"."due_on", "fee_schedule"."due_days") <= 1 and ("fee_schedule"."due_days" is null or "fee_schedule"."due_days" between 0 and 366));--> statement-breakpoint

-- Hand-written rules. They use the shared functions from migration 0003 and replace three of its functions with
-- stricter ones. Records made before this migration are not checked again.

-- Fee schedules ----------------------------------------------------------------------------------

-- What a schedule must hold before anyone can use it (D02, D03). A fee of zero waits for D07.
CREATE FUNCTION check_fee_content(schedule fee_schedule) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  has_dues boolean;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM fee_rule WHERE schedule_id = schedule.id) THEN
    PERFORM refuse('a fee schedule needs at least one fee');
  END IF;
  IF EXISTS (SELECT 1 FROM fee_rule WHERE schedule_id = schedule.id AND amount_minor <= 0) THEN
    PERFORM refuse('a fee of zero is not allowed');
  END IF;
  IF num_nonnulls(schedule.due_on, schedule.due_days) <> 1 THEN
    PERFORM refuse('a fee schedule needs one rule for the due date');
  END IF;
  SELECT EXISTS (SELECT 1 FROM fee_rule WHERE schedule_id = schedule.id
    AND purpose IN ('membership', 'joining', 'renewal')) INTO has_dues;
  IF has_dues IS DISTINCT FROM (num_nonnulls(schedule.renewal_year, schedule.term_starts_on, schedule.term_ends_on) = 3)
    OR num_nonnulls(schedule.renewal_year, schedule.term_starts_on, schedule.term_ends_on) NOT IN (0, 3) THEN
    PERFORM refuse('dues need a membership year with a first and last day, and other fees have none');
  END IF;
  IF EXISTS (
    SELECT 1 FROM fee_rule WHERE schedule_id = schedule.id AND CASE
      WHEN purpose IN ('membership', 'renewal') THEN
        tier_code IS NULL OR tier_name IS NULL OR coalesce(cardinality(global_statuses), 0) = 0
      WHEN purpose = 'joining' THEN tier_code IS NULL OR tier_name IS NULL OR global_statuses IS NOT NULL
      ELSE num_nonnulls(tier_code, tier_name, global_statuses) > 0
    END
  ) THEN
    PERFORM refuse('annual dues need a tier and its ICF Global conditions');
  END IF;
  IF EXISTS (
    SELECT 1 FROM fee_rule a JOIN fee_rule b ON b.schedule_id = a.schedule_id AND b.purpose = a.purpose AND b.id > a.id
    WHERE a.schedule_id = schedule.id
      AND (a.global_statuses && b.global_statuses OR (a.purpose = 'joining' AND a.tier_code = b.tier_code))
  ) THEN
    PERFORM refuse('two tiers cannot share the same conditions');
  END IF;
  IF EXISTS (
    SELECT 1 FROM fee_rule j WHERE j.schedule_id = schedule.id AND j.purpose = 'joining' AND NOT EXISTS (
      SELECT 1 FROM fee_rule m WHERE m.schedule_id = j.schedule_id AND m.purpose = 'membership' AND m.tier_code = j.tier_code)
  ) THEN
    PERFORM refuse('a joining fee needs annual dues of the same tier');
  END IF;
  IF EXISTS (
    SELECT 1 FROM fee_schedule other
    JOIN fee_rule theirs ON theirs.schedule_id = other.id
    JOIN fee_rule ours ON ours.schedule_id = schedule.id AND ours.purpose = theirs.purpose
    WHERE other.id <> schedule.id AND other.status = 'approved'
      AND daterange(other.effective_from, other.effective_to, '[]')
        && daterange(schedule.effective_from, schedule.effective_to, '[]')
      AND CASE WHEN ours.purpose IN ('membership', 'joining', 'renewal')
        THEN other.renewal_year = schedule.renewal_year ELSE theirs.code = ours.code END
  ) THEN
    PERFORM refuse('another approved fee schedule covers the same fee on the same days');
  END IF;
END;
$$;--> statement-breakpoint

-- The app may not delete business records. This takes one fee out of a draft, and nothing else. fee_rule_check still
-- refuses it once the draft was sent for approval.
CREATE FUNCTION remove_draft_fee(fee uuid, from_schedule uuid) RETURNS text
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  DELETE FROM fee_rule WHERE id = fee AND schedule_id = from_schedule RETURNING code;
$$;--> statement-breakpoint

CREATE OR REPLACE FUNCTION check_fee_schedule() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  open_columns text[];
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' OR NEW.approval_request_id IS NOT NULL THEN
      PERFORM refuse('a new fee schedule starts as a draft without an approval request');
    END IF;
    RETURN NEW;
  END IF;
  open_columns := CASE
    WHEN OLD.status = 'draft' AND NEW.status = 'draft' THEN ARRAY['approval_request_id']
    WHEN OLD.status = 'draft' AND NEW.status = 'approved' THEN ARRAY['status', 'approved_at']
    WHEN OLD.status = 'approved' AND NEW.status IN ('approved', 'retired') THEN ARRAY['status', 'effective_to']
    ELSE ARRAY[]::text[]
  END;
  IF (OLD.status <> 'draft' OR NEW.status <> 'draft' OR OLD.approval_request_id IS NOT NULL)
    AND to_jsonb(OLD) - open_columns IS DISTINCT FROM to_jsonb(NEW) - open_columns THEN
    PERFORM refuse('a fee schedule cannot be changed once sent for approval');
  END IF;
  -- An approved schedule can only end sooner. A longer life needs a new approved version.
  IF OLD.status = 'approved' AND NEW.effective_to IS DISTINCT FROM OLD.effective_to
    AND (NEW.effective_to IS NULL OR NEW.effective_to > OLD.effective_to) THEN
    PERFORM refuse('an approved fee schedule cannot be made longer');
  END IF;
  IF NEW.approval_request_id IS DISTINCT FROM OLD.approval_request_id THEN
    -- While a request waits, nobody may take the schedule out from under it.
    IF OLD.approval_request_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM approval_request r WHERE r.id = OLD.approval_request_id AND (r.withdrawn_at IS NOT NULL
        OR EXISTS (SELECT 1 FROM approval_decision d WHERE d.request_id = r.id AND d.decision = 'returned'))
    ) THEN
      PERFORM refuse('a fee schedule waits until its request is returned or withdrawn');
    END IF;
    IF NEW.approval_request_id IS NOT NULL THEN
      PERFORM require_open_request(NEW.approval_request_id, 'fee_schedule');
    END IF;
  END IF;
  IF OLD.status = 'draft' AND NEW.status = 'approved' THEN
    -- One at a time, so that two approvals cannot each miss the other.
    PERFORM pg_advisory_xact_lock(72419007);
    PERFORM require_approval(NEW.approval_request_id, 'fee_schedule');
    IF EXISTS (SELECT 1 FROM approval_decision
      WHERE request_id = NEW.approval_request_id AND decided_by = NEW.drafted_by) THEN
      PERFORM refuse('a person cannot approve fees they drafted');
    END IF;
    PERFORM check_fee_content(NEW);
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

-- Invoices ---------------------------------------------------------------------------------------

-- Run when an invoice is issued. An issued invoice says what is owed. It never says that anything was paid.
CREATE FUNCTION check_invoice_content(bill invoice) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  schedule fee_schedule;
  today date := (now() AT TIME ZONE 'Africa/Lagos')::date;
  dues integer;
  annual integer;
  others integer;
BEGIN
  IF num_nonnulls(bill.issued_at, bill.issued_by, bill.beneficiary_name, bill.payer_name, bill.due_on) < 5 THEN
    PERFORM refuse('an issued invoice needs who issued it, who benefits, who pays and when it is due');
  END IF;
  SELECT * INTO schedule FROM fee_schedule WHERE id = bill.fee_schedule_id FOR SHARE;
  IF today NOT BETWEEN schedule.effective_from AND coalesce(schedule.effective_to, today) THEN
    PERFORM refuse('the fee schedule is not in force today');
  END IF;
  IF bill.due_on IS DISTINCT FROM coalesce(schedule.due_on, today + schedule.due_days) OR bill.due_on < today THEN
    PERFORM refuse('the due date must follow the fee schedule');
  END IF;
  SELECT count(*) FILTER (WHERE purpose IN ('membership', 'joining', 'renewal')),
      count(*) FILTER (WHERE purpose IN ('membership', 'renewal')),
      count(*) FILTER (WHERE purpose NOT IN ('membership', 'joining', 'renewal'))
    INTO dues, annual, others FROM invoice_line WHERE invoice_id = bill.id;
  IF dues > 0 AND others > 0 THEN
    PERFORM refuse('dues need an invoice of their own');
  END IF;
  IF dues = 0 THEN
    IF num_nonnulls(bill.renewal_year, bill.tier_code, bill.tier_name, bill.global_status, bill.global_status_check_id,
      bill.application_id, bill.term_starts_on, bill.term_ends_on) > 0 THEN
      PERFORM refuse('only dues have a membership year, a tier or a term');
    END IF;
    RETURN;
  END IF;
  IF annual <> 1 OR EXISTS (SELECT 1 FROM invoice_line WHERE invoice_id = bill.id AND quantity <> 1) THEN
    PERFORM refuse('a dues invoice has one annual fee');
  END IF;
  IF (bill.renewal_year, bill.term_starts_on, bill.term_ends_on)
    IS DISTINCT FROM (schedule.renewal_year, schedule.term_starts_on, schedule.term_ends_on) THEN
    PERFORM refuse('the membership year must follow the fee schedule');
  END IF;
  IF bill.tier_code IS NULL OR bill.tier_name IS NULL OR bill.global_status IS NULL
    OR num_nonnulls(bill.global_status_check_id, bill.application_id) = 0
    OR EXISTS (
      SELECT 1 FROM invoice_line l JOIN fee_rule r ON r.id = l.fee_rule_id
      WHERE l.invoice_id = bill.id AND (r.tier_code <> bill.tier_code
        OR (r.global_statuses IS NOT NULL AND NOT bill.global_status = ANY (r.global_statuses)))
    )
    OR (bill.global_status_check_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM global_status_check WHERE id = bill.global_status_check_id AND member_id = bill.member_id
        AND status = bill.global_status))
    OR (bill.application_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM application WHERE id = bill.application_id AND member_id = bill.member_id AND status = 'approved'))
  THEN
    PERFORM refuse('the tier must follow from evidence about this member');
  END IF;
END;
$$;--> statement-breakpoint

CREATE OR REPLACE FUNCTION check_invoice() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  void_columns text[] := ARRAY['status', 'voided_at', 'voided_by', 'void_reason'];
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' THEN
      PERFORM refuse('a new invoice starts as a draft');
    END IF;
    IF NEW.replaces_invoice_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM invoice WHERE id = NEW.replaces_invoice_id AND status = 'void' AND member_id = NEW.member_id
    ) THEN
      PERFORM refuse('only a void invoice of the same member can be replaced');
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.id <> OLD.id OR NEW.reference <> OLD.reference
    OR NEW.replaces_invoice_id IS DISTINCT FROM OLD.replaces_invoice_id THEN
    PERFORM refuse('an invoice reference cannot be changed');
  END IF;
  IF OLD.status = 'draft' AND NEW.status = 'issued' THEN
    IF NEW.total_minor IS DISTINCT FROM (SELECT sum(amount_minor) FROM invoice_line WHERE invoice_id = NEW.id) THEN
      PERFORM refuse('the invoice total must equal its lines');
    END IF;
    -- Every line, whatever it is for. Nobody can type in a price.
    IF EXISTS (
      SELECT 1 FROM invoice_line l
      LEFT JOIN fee_rule r ON r.id = l.fee_rule_id AND r.schedule_id = NEW.fee_schedule_id
      LEFT JOIN fee_schedule s ON s.id = r.schedule_id AND s.status = 'approved' AND s.currency = NEW.currency
      WHERE l.invoice_id = NEW.id AND (s.id IS NULL OR r.amount_minor <> l.unit_minor OR r.purpose <> l.purpose)
    ) THEN
      PERFORM refuse('every fee must come from the approved fee schedule');
    END IF;
    PERFORM check_invoice_content(NEW);
  ELSIF OLD.status = 'issued' OR OLD.status = 'void' THEN
    IF OLD.status = 'void' OR to_jsonb(OLD) - void_columns IS DISTINCT FROM to_jsonb(NEW) - void_columns THEN
      PERFORM refuse('an issued invoice cannot be changed');
    END IF;
    IF NEW.status = 'void' AND (
      coalesce((SELECT sum(amount_minor) FROM allocation WHERE invoice_id = NEW.id), 0) <> 0
      OR EXISTS (SELECT 1 FROM adjustment WHERE invoice_id = NEW.id AND posted_at IS NOT NULL)
    ) THEN
      PERFORM refuse('an invoice with money applied to it cannot be voided');
    ELSIF NEW.status = 'void' AND NEW.voided_by IS NULL THEN
      PERFORM refuse('voiding an invoice needs a person');
    ELSIF NEW.status = 'void' AND EXISTS (
      SELECT 1 FROM payment_attempt WHERE invoice_id = NEW.id AND status IN ('pending', 'verified')
    ) THEN
      PERFORM refuse('an invoice with a payment on its way cannot be voided');
    ELSIF NEW.status NOT IN ('issued', 'void') THEN
      PERFORM refuse('an issued invoice cannot return to draft');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

-- Activation -------------------------------------------------------------------------------------

CREATE TRIGGER membership_activation_no_change BEFORE UPDATE OR DELETE ON membership_activation
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER membership_activation_no_truncate BEFORE TRUNCATE ON membership_activation
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint

-- Dues count as settled only through verified payments. An exemption does not count until D07 is answered.
CREATE FUNCTION check_membership_activation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  person member;
  bill invoice;
  settled bigint;
BEGIN
  SELECT * INTO person FROM member WHERE id = NEW.member_id FOR UPDATE;
  IF person.chapter_status <> 'pending' OR person.chapter_id IS NULL THEN
    PERFORM refuse('only a pending member with a Chapter ID can be activated');
  END IF;
  SELECT * INTO bill FROM invoice WHERE id = NEW.invoice_id FOR UPDATE;
  IF bill.status <> 'issued' OR bill.member_id <> NEW.member_id OR bill.renewal_year IS NULL OR NOT EXISTS (
    SELECT 1 FROM invoice_line WHERE invoice_id = bill.id AND purpose = 'membership'
  ) THEN
    PERFORM refuse('activation needs an issued dues invoice of this member');
  END IF;
  SELECT coalesce(sum(amount_minor), 0) INTO settled FROM allocation WHERE invoice_id = bill.id;
  IF settled < bill.total_minor OR NEW.settled_minor <> settled THEN
    PERFORM refuse('the dues are not settled by verified payments');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM application WHERE id = NEW.application_id AND member_id = NEW.member_id AND status = 'approved'
  ) THEN
    PERFORM refuse('activation needs an approved application');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM membership_term WHERE id = NEW.term_id AND member_id = NEW.member_id AND tier_code = bill.tier_code
      AND starts_on = bill.term_starts_on AND ends_on = bill.term_ends_on AND ended_early_on IS NULL
  ) THEN
    PERFORM refuse('the term must be the one on the invoice');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER membership_activation_check BEFORE INSERT ON membership_activation
  FOR EACH ROW EXECUTE FUNCTION check_membership_activation();--> statement-breakpoint

-- The other half: a pending member becomes active only with that proof. Runs after chapter_status_change_apply.
CREATE FUNCTION check_activation_proof() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NEW.from_status = 'pending' AND NEW.to_status = 'active'
    AND NOT EXISTS (SELECT 1 FROM membership_activation WHERE member_id = NEW.member_id) THEN
    PERFORM refuse('a pending member becomes active only through an activation');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER chapter_status_change_proof BEFORE INSERT ON chapter_status_change
  FOR EACH ROW EXECUTE FUNCTION check_activation_proof();--> statement-breakpoint

-- Checked at commit, so that an activation can never be left without its status change.
CREATE FUNCTION check_activation_done() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM chapter_status_change
    WHERE member_id = NEW.member_id AND from_status = 'pending' AND to_status = 'active') THEN
    PERFORM refuse('an activation must change the Chapter status');
  END IF;
  RETURN NULL;
END;
$$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER membership_activation_done AFTER INSERT ON membership_activation DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_activation_done();
