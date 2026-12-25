CREATE SEQUENCE "public"."correction_number" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "exception_closure" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"attempt_id" uuid,
	"notice_id" uuid,
	"finding" text NOT NULL,
	"evidence" text NOT NULL,
	"evidence_file_id" uuid,
	"external_reference" text,
	"approval_request_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	CONSTRAINT "exception_closure_approval_request_id_unique" UNIQUE("approval_request_id"),
	CONSTRAINT "exception_closure_finding" CHECK ("exception_closure"."finding" in ('returned', 'not_received', 'not_ours')),
	CONSTRAINT "exception_closure_target" CHECK (num_nonnulls("exception_closure"."attempt_id", "exception_closure"."notice_id") = 1),
	CONSTRAINT "exception_closure_returned" CHECK ("exception_closure"."finding" <> 'returned' or "exception_closure"."external_reference" is not null)
);
--> statement-breakpoint
CREATE TABLE "instalment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"amount_minor" bigint NOT NULL,
	"due_on" date NOT NULL,
	CONSTRAINT "instalment_position" UNIQUE("plan_id","position"),
	CONSTRAINT "instalment_amount" CHECK ("instalment"."amount_minor" > 0),
	CONSTRAINT "instalment_place" CHECK ("instalment"."position" between 1 and 12)
);
--> statement-breakpoint
CREATE TABLE "instalment_plan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"total_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"reason" text NOT NULL,
	"approval_request_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"approved_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"ended_by" text,
	"end_reason" text,
	CONSTRAINT "instalment_plan_approval_request_id_unique" UNIQUE("approval_request_id"),
	CONSTRAINT "instalment_plan_total" CHECK ("instalment_plan"."total_minor" > 0),
	CONSTRAINT "instalment_plan_ended" CHECK (num_nonnulls("instalment_plan"."ended_at", "instalment_plan"."ended_by", "instalment_plan"."end_reason") in (0, 3))
);
--> statement-breakpoint
CREATE TABLE "membership_review" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"invoice_id" uuid NOT NULL,
	"adjustment_id" uuid NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	"closed_by" text,
	"outcome" text,
	"note" text,
	CONSTRAINT "membership_review_outcome" CHECK ("membership_review"."outcome" in ('settled', 'kept', 'status_change')),
	CONSTRAINT "membership_review_closed" CHECK (("membership_review"."closed_at" is null) = ("membership_review"."outcome" is null)),
	CONSTRAINT "membership_review_person" CHECK ((coalesce("membership_review"."outcome", 'settled') = 'settled') = ("membership_review"."closed_by" is null) and ("membership_review"."closed_by" is null) = ("membership_review"."note" is null))
);
--> statement-breakpoint
ALTER TABLE "approval_request" DROP CONSTRAINT "approval_request_kind";--> statement-breakpoint
ALTER TABLE "provider_event" DROP CONSTRAINT "provider_event_outcome";--> statement-breakpoint
ALTER TABLE "provider_event" DROP CONSTRAINT "provider_event_held";--> statement-breakpoint
ALTER TABLE "adjustment" ADD COLUMN "evidence" text;--> statement-breakpoint
ALTER TABLE "adjustment" ADD COLUMN "evidence_file_id" uuid;--> statement-breakpoint
ALTER TABLE "adjustment" ADD COLUMN "executed_on" date;--> statement-breakpoint
ALTER TABLE "adjustment" ADD COLUMN "executed_note" text;--> statement-breakpoint
ALTER TABLE "adjustment" ADD COLUMN "executed_file_id" uuid;--> statement-breakpoint
ALTER TABLE "adjustment" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "adjustment" ADD COLUMN "cancelled_by" text;--> statement-breakpoint
ALTER TABLE "adjustment" ADD COLUMN "cancel_reason" text;--> statement-breakpoint
ALTER TABLE "exception_closure" ADD CONSTRAINT "exception_closure_attempt_id_payment_attempt_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."payment_attempt"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exception_closure" ADD CONSTRAINT "exception_closure_notice_id_provider_event_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."provider_event"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exception_closure" ADD CONSTRAINT "exception_closure_evidence_file_id_stored_file_id_fk" FOREIGN KEY ("evidence_file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exception_closure" ADD CONSTRAINT "exception_closure_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instalment" ADD CONSTRAINT "instalment_plan_id_instalment_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."instalment_plan"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instalment_plan" ADD CONSTRAINT "instalment_plan_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instalment_plan" ADD CONSTRAINT "instalment_plan_ended_by_user_id_fk" FOREIGN KEY ("ended_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "instalment_plan" ADD CONSTRAINT "instalment_plan_invoice_fk" FOREIGN KEY ("invoice_id","currency") REFERENCES "public"."invoice"("id","currency") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_review" ADD CONSTRAINT "membership_review_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_review" ADD CONSTRAINT "membership_review_invoice_id_invoice_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoice"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_review" ADD CONSTRAINT "membership_review_adjustment_id_adjustment_id_fk" FOREIGN KEY ("adjustment_id") REFERENCES "public"."adjustment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership_review" ADD CONSTRAINT "membership_review_closed_by_user_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "exception_closure_one_attempt" ON "exception_closure" USING btree ("attempt_id") WHERE "exception_closure"."closed_at" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "exception_closure_one_notice" ON "exception_closure" USING btree ("notice_id") WHERE "exception_closure"."closed_at" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "instalment_plan_one_open" ON "instalment_plan" USING btree ("invoice_id") WHERE "instalment_plan"."approved_at" is not null and "instalment_plan"."ended_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "membership_review_one_open" ON "membership_review" USING btree ("invoice_id") WHERE "membership_review"."closed_at" is null;--> statement-breakpoint
CREATE INDEX "membership_review_member_idx" ON "membership_review" USING btree ("member_id");--> statement-breakpoint
ALTER TABLE "adjustment" ADD CONSTRAINT "adjustment_evidence_file_id_stored_file_id_fk" FOREIGN KEY ("evidence_file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adjustment" ADD CONSTRAINT "adjustment_executed_file_id_stored_file_id_fk" FOREIGN KEY ("executed_file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adjustment" ADD CONSTRAINT "adjustment_cancelled_by_user_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "approval_request" ADD CONSTRAINT "approval_request_kind" CHECK ("approval_request"."kind" in ('fee_schedule', 'payment_match', 'adjustment', 'event_publication', 'certificate_release', 'minutes', 'access_change', 'member_change', 'renewal_cycle', 'instalment_plan', 'finance_exception'));--> statement-breakpoint
ALTER TABLE "adjustment" ADD CONSTRAINT "adjustment_cancelled" CHECK (num_nonnulls("adjustment"."cancelled_at", "adjustment"."cancelled_by", "adjustment"."cancel_reason") in (0, 3) and num_nonnulls("adjustment"."cancelled_at", "adjustment"."posted_at") < 2);--> statement-breakpoint
ALTER TABLE "provider_event" ADD CONSTRAINT "provider_event_outcome" CHECK ("provider_event"."outcome" in ('received', 'posted', 'ignored', 'held', 'resolved'));--> statement-breakpoint
ALTER TABLE "provider_event" ADD CONSTRAINT "provider_event_held" CHECK (("provider_event"."outcome" in ('held', 'resolved')) = ("provider_event"."hold_reason" is not null));--> statement-breakpoint

-- Hand-written rules. They use the shared functions from migration 0003.

-- What became of each payment --------------------------------------------------------------------

CREATE VIEW "payment_balance" AS
SELECT payment_id, member_id, currency, amount_minor, allocated_minor, returned_minor,
  amount_minor - allocated_minor - returned_minor AS credit_minor
FROM (
  SELECT p.id AS payment_id, p.currency, p.amount_minor,
    (SELECT CASE WHEN count(DISTINCT i.member_id) = 1 THEN min(i.member_id::text)::uuid END FROM invoice i
      WHERE i.id = (SELECT invoice_id FROM payment_attempt WHERE id = p.attempt_id)
        OR i.id IN (SELECT invoice_id FROM allocation WHERE payment_id = p.id)) AS member_id,
    coalesce((SELECT sum(a.amount_minor) FROM allocation a WHERE a.payment_id = p.id), 0)::bigint AS allocated_minor,
    coalesce((SELECT sum(j.amount_minor) FROM adjustment j WHERE j.payment_id = p.id
      AND j.kind IN ('refund', 'chargeback') AND j.posted_at IS NOT NULL), 0)::bigint AS returned_minor
  FROM payment p
) totals;--> statement-breakpoint

-- Corrections ------------------------------------------------------------------------------------

-- An approval request that can still lead to something: not withdrawn and not returned.
CREATE FUNCTION request_alive(request uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM approval_request WHERE id = request AND withdrawn_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM approval_decision WHERE request_id = request AND decision = 'returned');
$$;--> statement-breakpoint

-- Replaces the version of migration 0003. New: one open correction for each payment, a limit when it is asked for,
-- evidence, and proof that the money went back before a refund or chargeback counts.
CREATE OR REPLACE FUNCTION check_adjustment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  money payment_balance;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.posted_at IS NOT NULL OR NEW.posted_by IS NOT NULL OR NEW.cancelled_at IS NOT NULL THEN
      PERFORM refuse('an adjustment is posted only after approval');
    END IF;
    PERFORM require_open_request(NEW.approval_request_id, 'adjustment');
    IF NEW.kind <> 'exemption' THEN
      PERFORM 1 FROM payment WHERE id = NEW.payment_id FOR UPDATE;
      SELECT * INTO money FROM payment_balance WHERE payment_id = NEW.payment_id;
      IF NEW.kind = 'reversal' AND NEW.amount_minor IS DISTINCT FROM money.allocated_minor THEN
        PERFORM refuse('a reversal undoes everything the payment settles');
      ELSIF NEW.amount_minor > money.amount_minor - money.returned_minor THEN
        PERFORM refuse('more than the payment has left cannot be returned');
      END IF;
      IF EXISTS (SELECT 1 FROM adjustment a WHERE a.payment_id = NEW.payment_id AND a.posted_at IS NULL
        AND a.cancelled_at IS NULL AND request_alive(a.approval_request_id)) THEN
        PERFORM refuse('this payment already has an open correction');
      END IF;
      IF NEW.evidence IS NULL OR (NEW.kind = 'chargeback' AND NEW.external_reference IS NULL) THEN
        PERFORM refuse('a correction needs its evidence');
      END IF;
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.cancelled_at IS NOT NULL AND OLD.cancelled_at IS NULL THEN
    PERFORM require_approval(NEW.approval_request_id, 'adjustment');
    IF NEW.kind = 'exemption' THEN
      PERFORM refuse('only an approved correction of a payment can be cancelled');
    END IF;
  END IF;
  IF NEW.posted_at IS NOT NULL AND OLD.posted_at IS NULL THEN
    PERFORM 1 FROM payment WHERE id = NEW.payment_id FOR UPDATE;
    PERFORM 1 FROM invoice WHERE id = NEW.invoice_id FOR UPDATE;
    PERFORM require_approval(NEW.approval_request_id, 'adjustment');
    IF NEW.kind = 'exemption' AND NOT EXISTS (
      SELECT 1 FROM invoice i WHERE i.id = NEW.invoice_id AND i.status = 'issued'
        AND i.total_minor >= NEW.amount_minor + coalesce((
          SELECT sum(a.amount_minor) FROM adjustment a WHERE a.invoice_id = i.id AND a.posted_at IS NOT NULL), 0)
    ) THEN
      PERFORM refuse('an exemption cannot exceed an issued invoice');
    END IF;
    IF NEW.kind IN ('refund', 'chargeback')
      AND num_nonnulls(NEW.external_reference, NEW.executed_on, NEW.executed_note) < 3 THEN
      PERFORM refuse('money that went back needs its reference, its day and how it was checked');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

DROP TRIGGER adjustment_guard ON adjustment;--> statement-breakpoint
CREATE TRIGGER adjustment_guard BEFORE UPDATE ON adjustment FOR EACH ROW EXECUTE FUNCTION guard_row(
  'posted_at?', 'posted_by?', 'external_reference?', 'executed_on?', 'executed_note?', 'executed_file_id?',
  'cancelled_at?', 'cancelled_by?', 'cancel_reason?');--> statement-breakpoint

-- Replaces the version of migration 0012: the person who benefits has no part in any correction.
CREATE OR REPLACE FUNCTION check_exemption_people() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM invoice i JOIN member m ON m.id = i.member_id
    WHERE (i.id = NEW.invoice_id
        OR i.id = (SELECT a.invoice_id FROM payment p JOIN payment_attempt a ON a.id = p.attempt_id WHERE p.id = NEW.payment_id)
        OR i.id IN (SELECT invoice_id FROM allocation WHERE payment_id = NEW.payment_id))
      AND (m.user_id = (SELECT requested_by FROM approval_request WHERE id = NEW.approval_request_id)
        OR m.user_id IN (SELECT decided_by FROM approval_decision WHERE request_id = NEW.approval_request_id))
  ) THEN
    IF NEW.kind = 'exemption' THEN
      PERFORM refuse('a person cannot exempt themselves');
    END IF;
    PERFORM refuse('a person cannot correct their own payment');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

-- Checked at commit: a posted reversal took its whole amount off the invoices, and dues that had made or renewed a
-- membership and are open again have a review. Nobody can post one half.
CREATE FUNCTION check_correction_done() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NEW.kind = 'reversal' AND NEW.amount_minor IS DISTINCT FROM (
    SELECT -sum(amount_minor) FROM allocation WHERE adjustment_id = NEW.id
  ) THEN
    PERFORM refuse('a reversal must take its whole amount off the invoice');
  END IF;
  IF EXISTS (
    SELECT 1 FROM allocation a JOIN invoice_balance b ON b.invoice_id = a.invoice_id
    WHERE a.adjustment_id = NEW.id AND b.balance_minor > 0
      AND (EXISTS (SELECT 1 FROM membership_activation WHERE invoice_id = a.invoice_id)
        OR EXISTS (SELECT 1 FROM membership_renewal WHERE invoice_id = a.invoice_id))
      AND NOT EXISTS (SELECT 1 FROM membership_review WHERE invoice_id = a.invoice_id AND closed_at IS NULL)
  ) THEN
    PERFORM refuse('open dues of a membership need a review');
  END IF;
  RETURN NULL;
END;
$$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER adjustment_done AFTER UPDATE ON adjustment DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW WHEN (NEW.posted_at IS NOT NULL AND OLD.posted_at IS NULL AND NEW.kind <> 'exemption')
  EXECUTE FUNCTION check_correction_done();--> statement-breakpoint

-- Reviews of a membership ------------------------------------------------------------------------

CREATE FUNCTION check_membership_review() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.closed_at IS NOT NULL OR NOT EXISTS (
      SELECT 1 FROM invoice i JOIN allocation a ON a.invoice_id = i.id AND a.adjustment_id = NEW.adjustment_id
      WHERE i.id = NEW.invoice_id AND i.member_id = NEW.member_id
    ) THEN
      PERFORM refuse('a review starts open and names the correction that caused it');
    END IF;
    RETURN NEW;
  END IF;
  IF OLD.closed_at IS NOT NULL THEN
    PERFORM refuse('a closed review cannot be changed');
  END IF;
  IF NEW.outcome = 'settled' AND NOT EXISTS (
    SELECT 1 FROM invoice_balance WHERE invoice_id = NEW.invoice_id AND balance_minor <= 0
  ) THEN
    PERFORM refuse('the dues are still open');
  END IF;
  IF NEW.closed_by = (SELECT user_id FROM member WHERE id = NEW.member_id) THEN
    PERFORM refuse('a person cannot close the review of their own membership');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER membership_review_check BEFORE INSERT OR UPDATE ON membership_review
  FOR EACH ROW EXECUTE FUNCTION check_membership_review();--> statement-breakpoint
CREATE TRIGGER membership_review_guard BEFORE UPDATE ON membership_review FOR EACH ROW EXECUTE FUNCTION guard_row(
  'closed_at?', 'closed_by?', 'outcome?', 'note?');--> statement-breakpoint

-- Instalments ------------------------------------------------------------------------------------

CREATE FUNCTION check_instalment_plan() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  open_minor bigint;
BEGIN
  PERFORM 1 FROM invoice WHERE id = NEW.invoice_id FOR UPDATE;
  SELECT balance_minor INTO open_minor FROM invoice_balance WHERE invoice_id = NEW.invoice_id;
  IF EXISTS (
    SELECT 1 FROM invoice i JOIN member m ON m.id = i.member_id
    WHERE i.id = NEW.invoice_id AND (
      m.user_id = (SELECT requested_by FROM approval_request WHERE id = NEW.approval_request_id)
      OR m.user_id IN (SELECT decided_by FROM approval_decision WHERE request_id = NEW.approval_request_id))
  ) THEN
    PERFORM refuse('a person cannot arrange their own instalments');
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.approved_at IS NOT NULL OR NEW.ended_at IS NOT NULL THEN
      PERFORM refuse('instalments start only after approval');
    END IF;
    PERFORM require_open_request(NEW.approval_request_id, 'instalment_plan');
    IF open_minor IS DISTINCT FROM NEW.total_minor THEN
      PERFORM refuse('instalments cover the whole balance');
    END IF;
    IF EXISTS (SELECT 1 FROM instalment_plan p WHERE p.invoice_id = NEW.invoice_id AND p.ended_at IS NULL
      AND request_alive(p.approval_request_id)) THEN
      PERFORM refuse('this invoice already has an arrangement');
    END IF;
  ELSIF NEW.approved_at IS NOT NULL AND OLD.approved_at IS NULL THEN
    PERFORM require_approval(NEW.approval_request_id, 'instalment_plan');
    IF open_minor IS DISTINCT FROM NEW.total_minor THEN
      PERFORM refuse('the balance changed since the instalments were asked for');
    END IF;
  ELSIF NEW.ended_at IS NOT NULL AND NEW.approved_at IS NULL THEN
    PERFORM refuse('only an approved arrangement can end');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER instalment_plan_check BEFORE INSERT OR UPDATE ON instalment_plan
  FOR EACH ROW EXECUTE FUNCTION check_instalment_plan();--> statement-breakpoint
CREATE TRIGGER instalment_plan_guard BEFORE UPDATE ON instalment_plan FOR EACH ROW EXECUTE FUNCTION guard_row(
  'approved_at?', 'ended_at?', 'ended_by?', 'end_reason?');--> statement-breakpoint

CREATE FUNCTION check_instalment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM require_open_request((SELECT approval_request_id FROM instalment_plan WHERE id = NEW.plan_id), 'instalment_plan');
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER instalment_check BEFORE INSERT ON instalment
  FOR EACH ROW EXECUTE FUNCTION check_instalment();--> statement-breakpoint

CREATE FUNCTION check_instalments_whole() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF (SELECT (count(*) >= 2 AND max(position) = count(*) AND sum(amount_minor) = NEW.total_minor) FROM instalment
      WHERE plan_id = NEW.id) IS NOT TRUE
    OR EXISTS (SELECT 1 FROM instalment a JOIN instalment b ON b.plan_id = a.plan_id AND b.position = a.position + 1
      WHERE a.plan_id = NEW.id AND b.due_on <= a.due_on) THEN
    PERFORM refuse('the instalments must be in order and add up to the balance');
  END IF;
  RETURN NULL;
END;
$$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER instalment_plan_whole AFTER INSERT OR UPDATE ON instalment_plan DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_instalments_whole();--> statement-breakpoint

-- Runs before payment_attempt_check, because triggers run in the order of their names. Nobody can start to pay a
-- part unless that was approved for this invoice.
CREATE FUNCTION check_attempt_part() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM invoice WHERE id = NEW.invoice_id FOR UPDATE;
  IF NEW.amount_minor < (SELECT balance_minor FROM invoice_balance WHERE invoice_id = NEW.invoice_id)
    AND NOT EXISTS (SELECT 1 FROM instalment_plan WHERE invoice_id = NEW.invoice_id
      AND approved_at IS NOT NULL AND ended_at IS NULL) THEN
    PERFORM refuse('paying a part needs approved instalments');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER payment_attempt_a_part BEFORE INSERT ON payment_attempt
  FOR EACH ROW EXECUTE FUNCTION check_attempt_part();--> statement-breakpoint

-- Money and notices that can never be recorded ----------------------------------------------------

CREATE FUNCTION check_exception_closure() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM payment_attempt a JOIN invoice i ON i.id = a.invoice_id JOIN member m ON m.id = i.member_id
    WHERE (a.id = NEW.attempt_id OR a.id = (SELECT attempt_id FROM provider_event WHERE id = NEW.notice_id))
      AND (m.user_id = (SELECT requested_by FROM approval_request WHERE id = NEW.approval_request_id)
        OR m.user_id IN (SELECT decided_by FROM approval_decision WHERE request_id = NEW.approval_request_id))
  ) THEN
    PERFORM refuse('a person cannot close a question about their own payment');
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.closed_at IS NOT NULL THEN
      PERFORM refuse('a question is closed only after approval');
    END IF;
    PERFORM require_open_request(NEW.approval_request_id, 'finance_exception');
    PERFORM 1 FROM payment_attempt WHERE id = NEW.attempt_id FOR UPDATE;
    PERFORM 1 FROM provider_event WHERE id = NEW.notice_id FOR UPDATE;
    IF (NEW.attempt_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM payment_attempt WHERE id = NEW.attempt_id AND status = 'mismatched'))
      OR (NEW.notice_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM provider_event WHERE id = NEW.notice_id
        AND outcome = 'held' AND hold_reason IN ('unknown_reference', 'not_confirmed', 'correction'))) THEN
      PERFORM refuse('only money that does not agree or a held notice can be closed');
    END IF;
    IF EXISTS (SELECT 1 FROM exception_closure c
      WHERE (c.attempt_id = NEW.attempt_id OR c.notice_id = NEW.notice_id) AND request_alive(c.approval_request_id)) THEN
      PERFORM refuse('someone already asked to close this');
    END IF;
  ELSIF NEW.closed_at IS NOT NULL AND OLD.closed_at IS NULL THEN
    PERFORM require_approval(NEW.approval_request_id, 'finance_exception');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER exception_closure_check BEFORE INSERT OR UPDATE ON exception_closure
  FOR EACH ROW EXECUTE FUNCTION check_exception_closure();--> statement-breakpoint
CREATE TRIGGER exception_closure_guard BEFORE UPDATE ON exception_closure FOR EACH ROW EXECUTE FUNCTION guard_row('closed_at?');--> statement-breakpoint

-- Replaces the version of migration 0014. New: "resolved" for a held notice that was dealt with.
CREATE OR REPLACE FUNCTION check_provider_event() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.outcome NOT IN ('received', 'ignored') OR NEW.attempt_id IS NOT NULL THEN
      PERFORM refuse('a payment notice starts without a result');
    END IF;
  ELSIF NEW.outcome <> OLD.outcome AND (OLD.outcome IN ('posted', 'ignored', 'resolved') OR NEW.outcome = 'received'
    OR (NEW.outcome = 'resolved' AND OLD.outcome <> 'held')) THEN
    PERFORM refuse('a payment notice cannot go from ' || OLD.outcome || ' to ' || NEW.outcome);
  END IF;
  IF (NEW.processed_at IS NULL) <> (NEW.outcome = 'received') THEN
    PERFORM refuse('a processed payment notice needs a time');
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.outcome = 'posted' AND NOT EXISTS (
    SELECT 1 FROM payment p JOIN payment_attempt a ON a.id = p.attempt_id
      WHERE a.id = NEW.attempt_id AND a.provider = NEW.provider AND a.provider_reference = NEW.provider_reference
  ) THEN
    PERFORM refuse('a posted payment notice needs its payment');
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.outcome = 'resolved' AND OLD.outcome = 'held' AND (
    NEW.hold_reason IS DISTINCT FROM OLD.hold_reason OR NOT (
      EXISTS (SELECT 1 FROM exception_closure c WHERE c.closed_at IS NOT NULL
        AND (c.notice_id = NEW.id OR (c.attempt_id = NEW.attempt_id AND OLD.hold_reason = 'mismatched')))
      OR (OLD.hold_reason = 'correction' AND EXISTS (SELECT 1 FROM adjustment j JOIN payment p ON p.id = j.payment_id
        WHERE p.attempt_id = NEW.attempt_id AND j.kind IN ('refund', 'chargeback') AND j.posted_at IS NOT NULL)))
  ) THEN
    PERFORM refuse('a held notice is resolved only by an approved correction or closure');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

-- Voiding ----------------------------------------------------------------------------------------

-- Replaces the version of migration 0011. New: a confirmed payment that is posted is no longer on its way, so an
-- invoice whose money all went back can be voided.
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
      SELECT 1 FROM payment_attempt a WHERE a.invoice_id = NEW.id AND (a.status = 'pending'
        OR (a.status = 'verified' AND NOT EXISTS (SELECT 1 FROM payment p WHERE p.attempt_id = a.id)))
    ) THEN
      PERFORM refuse('an invoice with a payment on its way cannot be voided');
    ELSIF NEW.status NOT IN ('issued', 'void') THEN
      PERFORM refuse('an issued invoice cannot return to draft');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
-- Replaces the version of migration 0013. New: money that does not agree no longer waits once its question is closed.
CREATE OR REPLACE FUNCTION check_void_attempts() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM payment_attempt a WHERE a.invoice_id = NEW.id AND (a.status = 'started'
    OR (a.status = 'mismatched' AND NOT EXISTS (
      SELECT 1 FROM exception_closure c WHERE c.attempt_id = a.id AND c.closed_at IS NOT NULL)))) THEN
    PERFORM refuse('an invoice with a payment on its way cannot be voided');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

-- Protection of the new rows ---------------------------------------------------------------------

DO $$
DECLARE
  target text;
BEGIN
  EXECUTE 'CREATE TRIGGER instalment_no_change BEFORE UPDATE ON instalment FOR EACH ROW EXECUTE FUNCTION reject_change()';
  FOREACH target IN ARRAY ARRAY['instalment', 'instalment_plan', 'exception_closure', 'membership_review'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION reject_change()',
      target || '_no_delete', target);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION reject_change()',
      target || '_no_truncate', target);
  END LOOP;
END;
$$;
