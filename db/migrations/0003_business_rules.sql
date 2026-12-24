-- Rules that columns and unique keys cannot express. They hold for every program, including the owner role.
-- Functions run as the owner with a fixed search path because the app role cannot lock tables it cannot update.

CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
ALTER TABLE "membership_term" ADD CONSTRAINT "membership_term_no_overlap" EXCLUDE USING gist (
  "member_id" WITH =, daterange("starts_on", coalesce("ended_early_on", "ends_on"), '[]') WITH &&
);--> statement-breakpoint

-- Shared helpers ---------------------------------------------------------------------------------

CREATE FUNCTION refuse(message text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION USING MESSAGE = message, ERRCODE = 'check_violation';
END;
$$;--> statement-breakpoint

CREATE FUNCTION reject_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = 'check_violation';
END;
$$;--> statement-breakpoint

-- Arguments are the columns that may change. "name?" may be filled in once and then never changed.
CREATE FUNCTION guard_row() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  before jsonb := to_jsonb(OLD);
  after jsonb := to_jsonb(NEW);
  argument text;
  col text;
BEGIN
  FOREACH argument IN ARRAY TG_ARGV LOOP
    col := rtrim(argument, '?');
    IF argument = col OR before ->> col IS NULL THEN
      before := before - col;
      after := after - col;
    END IF;
  END LOOP;
  IF before IS DISTINCT FROM after THEN
    RAISE EXCEPTION '% has details that cannot be changed', TG_TABLE_NAME USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

-- The request must be the right kind and still undecided, so approval always covers the final content.
CREATE FUNCTION require_open_request(request uuid, expected_kind text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  found_request approval_request;
BEGIN
  SELECT * INTO found_request FROM approval_request WHERE id = request FOR UPDATE;
  IF found_request.kind IS DISTINCT FROM expected_kind OR found_request.withdrawn_at IS NOT NULL
    OR EXISTS (SELECT 1 FROM approval_decision WHERE request_id = request) THEN
    PERFORM refuse('needs an undecided approval request of kind ' || expected_kind);
  END IF;
END;
$$;--> statement-breakpoint

CREATE FUNCTION require_approval(request uuid, expected_kind text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  found_request approval_request;
  approvals integer;
  returns integer;
BEGIN
  SELECT * INTO found_request FROM approval_request WHERE id = request FOR UPDATE;
  SELECT count(*) FILTER (WHERE decision = 'approved'), count(*) FILTER (WHERE decision = 'returned')
    INTO approvals, returns FROM approval_decision WHERE request_id = request;
  IF found_request.kind IS DISTINCT FROM expected_kind OR found_request.withdrawn_at IS NOT NULL
    OR returns > 0 OR approvals < found_request.required_approvals THEN
    PERFORM refuse('approval is not complete');
  END IF;
END;
$$;--> statement-breakpoint

-- Approvals --------------------------------------------------------------------------------------

CREATE FUNCTION check_approval_decision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  request approval_request;
BEGIN
  SELECT * INTO request FROM approval_request WHERE id = NEW.request_id FOR UPDATE;
  IF request.requested_by = NEW.decided_by THEN
    PERFORM refuse('a person cannot decide their own request');
  END IF;
  IF request.withdrawn_at IS NOT NULL
    OR EXISTS (SELECT 1 FROM approval_decision WHERE request_id = NEW.request_id AND decision = 'returned')
    OR (SELECT count(*) FROM approval_decision WHERE request_id = NEW.request_id) >= request.required_approvals THEN
    PERFORM refuse('this request is already closed');
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM role_assignment
    WHERE user_id = NEW.decided_by AND role = NEW.acting_role AND revoked_at IS NULL
      AND starts_at <= now() AND (ends_at IS NULL OR ends_at > now())
  ) THEN
    PERFORM refuse('the person does not hold the role they are acting in');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER approval_decision_check BEFORE INSERT ON "approval_decision"
  FOR EACH ROW EXECUTE FUNCTION check_approval_decision();--> statement-breakpoint

CREATE FUNCTION check_approval_withdrawal() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF (SELECT count(*) FROM approval_decision WHERE request_id = NEW.id) >= NEW.required_approvals THEN
    PERFORM refuse('a decided request cannot be withdrawn');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER approval_request_withdraw BEFORE UPDATE ON "approval_request"
  FOR EACH ROW EXECUTE FUNCTION check_approval_withdrawal();--> statement-breakpoint

-- Members ----------------------------------------------------------------------------------------

CREATE FUNCTION check_member() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.chapter_status <> 'pending' THEN
      PERFORM refuse('a new member starts as pending');
    END IF;
  ELSIF NEW.chapter_status <> OLD.chapter_status AND pg_trigger_depth() < 2 THEN
    PERFORM refuse('chapter status changes only through chapter_status_change');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER member_status BEFORE INSERT OR UPDATE ON "member"
  FOR EACH ROW EXECUTE FUNCTION check_member();--> statement-breakpoint

CREATE FUNCTION apply_chapter_status_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  person member;
  has_history boolean;
BEGIN
  SELECT * INTO person FROM member WHERE id = NEW.member_id FOR UPDATE;
  has_history := EXISTS (SELECT 1 FROM chapter_status_change WHERE member_id = NEW.member_id);
  IF (NEW.from_status IS NULL) = has_history
    OR (has_history AND NEW.from_status <> person.chapter_status) THEN
    PERFORM refuse('the starting status is not the current status');
  END IF;
  IF NEW.to_status = 'active' AND NEW.actor_id = person.user_id THEN
    PERFORM refuse('a person cannot activate their own membership');
  END IF;
  UPDATE member SET chapter_status = NEW.to_status, updated_at = now() WHERE id = NEW.member_id;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER chapter_status_change_apply BEFORE INSERT ON "chapter_status_change"
  FOR EACH ROW EXECUTE FUNCTION apply_chapter_status_change();--> statement-breakpoint

-- The argument names the column that holds the reviewer.
CREATE FUNCTION refuse_self_verification() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM member WHERE id = NEW.member_id AND user_id = to_jsonb(NEW) ->> TG_ARGV[0]
  ) THEN
    PERFORM refuse('a person cannot verify their own record');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER verified_global_id_reviewer BEFORE INSERT ON "verified_global_id"
  FOR EACH ROW EXECUTE FUNCTION refuse_self_verification('verified_by');--> statement-breakpoint
CREATE TRIGGER verified_credential_reviewer BEFORE INSERT ON "verified_credential"
  FOR EACH ROW EXECUTE FUNCTION refuse_self_verification('verified_by');--> statement-breakpoint
CREATE TRIGGER global_status_check_reviewer BEFORE INSERT ON "global_status_check"
  FOR EACH ROW EXECUTE FUNCTION refuse_self_verification('recorded_by');--> statement-breakpoint

-- Applications -----------------------------------------------------------------------------------

CREATE FUNCTION check_application() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' THEN
      PERFORM refuse('a new application starts as a draft');
    END IF;
  ELSIF NEW.status <> OLD.status THEN
    IF pg_trigger_depth() < 2 THEN
      PERFORM refuse('application status changes only through application_change');
    END IF;
  ELSIF NEW.answers <> OLD.answers AND OLD.status NOT IN ('draft', 'information_requested') THEN
    PERFORM refuse('answers cannot be changed after submission');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER application_status BEFORE INSERT OR UPDATE ON "application"
  FOR EACH ROW EXECUTE FUNCTION check_application();--> statement-breakpoint

CREATE FUNCTION apply_application_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  target application;
BEGIN
  SELECT * INTO target FROM application WHERE id = NEW.application_id FOR UPDATE;
  IF NEW.from_status <> target.status THEN
    PERFORM refuse('the starting status is not the current status');
  END IF;
  IF NEW.to_status IN ('information_requested', 'approved', 'declined')
    AND NEW.actor_id = target.applicant_user_id THEN
    PERFORM refuse('a person cannot decide their own application');
  END IF;
  UPDATE application SET status = NEW.to_status, updated_at = now() WHERE id = NEW.application_id;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER application_change_apply BEFORE INSERT ON "application_change"
  FOR EACH ROW EXECUTE FUNCTION apply_application_change();--> statement-breakpoint

CREATE FUNCTION check_application_evidence() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  current_status text;
BEGIN
  SELECT status INTO current_status FROM application WHERE id = NEW.application_id FOR UPDATE;
  IF current_status NOT IN ('draft', 'information_requested') THEN
    PERFORM refuse('evidence cannot be added after submission');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER application_evidence_check BEFORE INSERT ON "application_evidence"
  FOR EACH ROW EXECUTE FUNCTION check_application_evidence();--> statement-breakpoint

CREATE FUNCTION check_evidence_review() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM application_evidence e JOIN application a ON a.id = e.application_id
    WHERE e.id = NEW.evidence_id AND NEW.reviewed_by IN (e.submitted_by, a.applicant_user_id)
  ) THEN
    PERFORM refuse('a person cannot review their own evidence');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER evidence_review_check BEFORE INSERT ON "evidence_review"
  FOR EACH ROW EXECUTE FUNCTION check_evidence_review();--> statement-breakpoint

-- Fees and invoices ------------------------------------------------------------------------------

CREATE FUNCTION check_fee_schedule() RETURNS trigger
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
  IF NEW.approval_request_id IS DISTINCT FROM OLD.approval_request_id
    AND NEW.approval_request_id IS NOT NULL THEN
    PERFORM require_open_request(NEW.approval_request_id, 'fee_schedule');
  END IF;
  IF OLD.status = 'draft' AND NEW.status = 'approved' THEN
    PERFORM require_approval(NEW.approval_request_id, 'fee_schedule');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER fee_schedule_check BEFORE INSERT OR UPDATE ON "fee_schedule"
  FOR EACH ROW EXECUTE FUNCTION check_fee_schedule();--> statement-breakpoint

CREATE FUNCTION check_fee_rule() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  schedule fee_schedule;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.schedule_id <> OLD.schedule_id THEN
    PERFORM refuse('a fee cannot move to another schedule');
  END IF;
  SELECT * INTO schedule FROM fee_schedule WHERE id = coalesce(NEW.schedule_id, OLD.schedule_id) FOR UPDATE;
  IF schedule.status <> 'draft' OR schedule.approval_request_id IS NOT NULL THEN
    PERFORM refuse('fees cannot be changed once sent for approval');
  END IF;
  RETURN coalesce(NEW, OLD);
END;
$$;--> statement-breakpoint
CREATE TRIGGER fee_rule_check BEFORE INSERT OR UPDATE OR DELETE ON "fee_rule"
  FOR EACH ROW EXECUTE FUNCTION check_fee_rule();--> statement-breakpoint

CREATE FUNCTION check_invoice() RETURNS trigger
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
    IF EXISTS (
      SELECT 1 FROM invoice_line l
      LEFT JOIN fee_rule r ON r.id = l.fee_rule_id AND r.schedule_id = NEW.fee_schedule_id
      LEFT JOIN fee_schedule s ON s.id = r.schedule_id AND s.status = 'approved' AND s.currency = NEW.currency
      WHERE l.invoice_id = NEW.id AND (l.purpose <> 'other' OR l.fee_rule_id IS NOT NULL)
        AND (s.id IS NULL OR r.amount_minor <> l.unit_minor OR r.purpose <> l.purpose)
    ) THEN
      PERFORM refuse('every fee must come from the approved fee schedule');
    END IF;
  ELSIF OLD.status = 'issued' OR OLD.status = 'void' THEN
    IF OLD.status = 'void' OR to_jsonb(OLD) - void_columns IS DISTINCT FROM to_jsonb(NEW) - void_columns THEN
      PERFORM refuse('an issued invoice cannot be changed');
    END IF;
    IF NEW.status = 'void' AND (
      coalesce((SELECT sum(amount_minor) FROM allocation WHERE invoice_id = NEW.id), 0) <> 0
      OR EXISTS (SELECT 1 FROM adjustment WHERE invoice_id = NEW.id AND posted_at IS NOT NULL)
    ) THEN
      PERFORM refuse('an invoice with money applied to it cannot be voided');
    ELSIF NEW.status NOT IN ('issued', 'void') THEN
      PERFORM refuse('an issued invoice cannot return to draft');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER invoice_check BEFORE INSERT OR UPDATE ON "invoice"
  FOR EACH ROW EXECUTE FUNCTION check_invoice();--> statement-breakpoint

CREATE FUNCTION check_invoice_line() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  current_status text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.invoice_id <> OLD.invoice_id THEN
    PERFORM refuse('a line cannot move to another invoice');
  END IF;
  SELECT status INTO current_status FROM invoice WHERE id = coalesce(NEW.invoice_id, OLD.invoice_id) FOR UPDATE;
  IF current_status <> 'draft' THEN
    PERFORM refuse('lines of an issued invoice cannot be changed');
  END IF;
  RETURN coalesce(NEW, OLD);
END;
$$;--> statement-breakpoint
CREATE TRIGGER invoice_line_check BEFORE INSERT OR UPDATE OR DELETE ON "invoice_line"
  FOR EACH ROW EXECUTE FUNCTION check_invoice_line();--> statement-breakpoint

-- Payments ---------------------------------------------------------------------------------------

CREATE FUNCTION check_payment_match() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM bank_entry WHERE id = NEW.bank_entry_id AND amount_minor > 0 FOR UPDATE;
  IF NOT FOUND OR EXISTS (SELECT 1 FROM payment WHERE bank_entry_id = NEW.bank_entry_id)
    OR EXISTS (SELECT 1 FROM settlement WHERE bank_entry_id = NEW.bank_entry_id) THEN
    PERFORM refuse('only an unused incoming bank entry can be matched');
  END IF;
  PERFORM require_open_request(NEW.approval_request_id, 'payment_match');
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER payment_match_check BEFORE INSERT ON "payment_match"
  FOR EACH ROW EXECUTE FUNCTION check_payment_match();--> statement-breakpoint

CREATE FUNCTION check_payment_match_line() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  request uuid;
  available bigint;
BEGIN
  SELECT m.approval_request_id, b.amount_minor INTO request, available
    FROM payment_match m JOIN bank_entry b ON b.id = m.bank_entry_id WHERE m.id = NEW.match_id;
  PERFORM require_open_request(request, 'payment_match');
  IF NEW.amount_minor + coalesce(
    (SELECT sum(amount_minor) FROM payment_match_line WHERE match_id = NEW.match_id), 0) > available THEN
    PERFORM refuse('a match cannot exceed the bank entry');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER payment_match_line_check BEFORE INSERT ON "payment_match_line"
  FOR EACH ROW EXECUTE FUNCTION check_payment_match_line();--> statement-breakpoint

CREATE FUNCTION check_payment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  attempt payment_attempt;
  entry bank_entry;
  found_match payment_match;
BEGIN
  IF NEW.channel = 'gateway' THEN
    SELECT * INTO attempt FROM payment_attempt WHERE id = NEW.attempt_id FOR UPDATE;
    IF (attempt.status, attempt.provider, attempt.provider_reference, attempt.amount_minor, attempt.currency)
      IS DISTINCT FROM ('verified', NEW.provider, NEW.external_reference, NEW.amount_minor, NEW.currency) THEN
      PERFORM refuse('the payment does not agree with a verified attempt');
    END IF;
    RETURN NEW;
  END IF;
  SELECT * INTO entry FROM bank_entry WHERE id = NEW.bank_entry_id FOR UPDATE;
  IF (entry.external_key, entry.amount_minor) IS DISTINCT FROM (NEW.external_reference, NEW.amount_minor)
    OR EXISTS (SELECT 1 FROM settlement WHERE bank_entry_id = NEW.bank_entry_id) THEN
    PERFORM refuse('the payment does not agree with an unused bank entry');
  END IF;
  IF NEW.match_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM payment_match WHERE bank_entry_id = NEW.bank_entry_id) THEN
      PERFORM refuse('this bank entry needs an approved match');
    END IF;
  ELSE
    SELECT * INTO found_match FROM payment_match WHERE id = NEW.match_id;
    IF found_match.bank_entry_id IS DISTINCT FROM NEW.bank_entry_id THEN
      PERFORM refuse('the match belongs to another bank entry');
    END IF;
    PERFORM require_approval(found_match.approval_request_id, 'payment_match');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER payment_check BEFORE INSERT ON "payment"
  FOR EACH ROW EXECUTE FUNCTION check_payment();--> statement-breakpoint

CREATE FUNCTION check_adjustment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.posted_at IS NOT NULL OR NEW.posted_by IS NOT NULL THEN
      PERFORM refuse('an adjustment is posted only after approval');
    END IF;
    PERFORM require_open_request(NEW.approval_request_id, 'adjustment');
  ELSIF NEW.posted_at IS NOT NULL AND OLD.posted_at IS NULL THEN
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
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER adjustment_check BEFORE INSERT OR UPDATE ON "adjustment"
  FOR EACH ROW EXECUTE FUNCTION check_adjustment();--> statement-breakpoint

CREATE FUNCTION check_allocation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  paid payment;
  invoice_status text;
  approved_minor bigint;
BEGIN
  SELECT * INTO paid FROM payment WHERE id = NEW.payment_id FOR UPDATE;
  SELECT status INTO invoice_status FROM invoice WHERE id = NEW.invoice_id FOR UPDATE;
  IF NEW.amount_minor < 0 THEN
    IF NOT EXISTS (
      SELECT 1 FROM allocation WHERE id = NEW.reversal_of_id AND payment_id = NEW.payment_id
        AND invoice_id = NEW.invoice_id AND amount_minor = -NEW.amount_minor
    ) THEN
      PERFORM refuse('a reversal must undo one whole allocation');
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM adjustment WHERE id = NEW.adjustment_id AND payment_id = NEW.payment_id AND posted_at IS NOT NULL
    ) THEN
      PERFORM refuse('a reversal needs a posted adjustment');
    END IF;
    RETURN NEW;
  END IF;
  IF invoice_status IS DISTINCT FROM 'issued' THEN
    PERFORM refuse('money can only be applied to an issued invoice');
  END IF;
  IF paid.channel = 'gateway' AND NOT EXISTS (
    SELECT 1 FROM payment_attempt WHERE id = paid.attempt_id AND invoice_id = NEW.invoice_id
  ) THEN
    PERFORM refuse('a gateway payment belongs to the invoice it was started for');
  END IF;
  IF paid.match_id IS NOT NULL THEN
    SELECT amount_minor INTO approved_minor FROM payment_match_line
      WHERE match_id = paid.match_id AND invoice_id = NEW.invoice_id;
    IF NEW.amount_minor + coalesce((
      SELECT sum(amount_minor) FROM allocation WHERE payment_id = paid.id AND invoice_id = NEW.invoice_id), 0)
      > coalesce(approved_minor, 0) THEN
      PERFORM refuse('the allocation goes beyond the approved match');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER allocation_check BEFORE INSERT ON "allocation"
  FOR EACH ROW EXECUTE FUNCTION check_allocation();--> statement-breakpoint

-- Checked at commit, so a refund and the reversal it needs can be recorded in either order.
CREATE FUNCTION check_payment_balance() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  available bigint;
  allocated numeric;
  returned numeric;
BEGIN
  IF NEW.payment_id IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT amount_minor INTO available FROM payment WHERE id = NEW.payment_id FOR UPDATE;
  SELECT coalesce(sum(amount_minor), 0) INTO allocated FROM allocation WHERE payment_id = NEW.payment_id;
  SELECT coalesce(sum(amount_minor), 0) INTO returned FROM adjustment
    WHERE payment_id = NEW.payment_id AND kind IN ('refund', 'chargeback') AND posted_at IS NOT NULL;
  IF allocated + returned > available THEN
    PERFORM refuse('more than the payment has been allocated or returned');
  END IF;
  RETURN NULL;
END;
$$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER allocation_balance AFTER INSERT ON "allocation" DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_payment_balance();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER adjustment_balance AFTER INSERT OR UPDATE ON "adjustment" DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_payment_balance();--> statement-breakpoint

CREATE FUNCTION check_receipt() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM allocation WHERE id = NEW.allocation_id AND amount_minor > 0) THEN
    PERFORM refuse('a receipt needs money applied to an invoice');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER receipt_check BEFORE INSERT ON "receipt"
  FOR EACH ROW EXECUTE FUNCTION check_receipt();--> statement-breakpoint

CREATE FUNCTION check_settlement() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  entry_minor bigint;
BEGIN
  IF NEW.bank_entry_id IS NOT NULL THEN
    SELECT amount_minor INTO entry_minor FROM bank_entry WHERE id = NEW.bank_entry_id FOR UPDATE;
    IF entry_minor IS DISTINCT FROM NEW.net_minor
      OR EXISTS (SELECT 1 FROM payment WHERE bank_entry_id = NEW.bank_entry_id)
      OR EXISTS (SELECT 1 FROM payment_match WHERE bank_entry_id = NEW.bank_entry_id) THEN
      PERFORM refuse('the settlement does not agree with an unused bank entry');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER settlement_check BEFORE INSERT OR UPDATE ON "settlement"
  FOR EACH ROW EXECUTE FUNCTION check_settlement();--> statement-breakpoint

CREATE VIEW "invoice_balance" AS
SELECT invoice_id, member_id, currency, total_minor, allocated_minor, exempted_minor,
  total_minor - allocated_minor - exempted_minor AS balance_minor,
  CASE
    WHEN allocated_minor + exempted_minor > total_minor THEN 'overpaid'
    WHEN allocated_minor = 0 AND exempted_minor = total_minor THEN 'exempt'
    WHEN allocated_minor + exempted_minor = total_minor THEN 'paid'
    WHEN allocated_minor + exempted_minor > 0 THEN 'part_paid'
    ELSE 'due'
  END AS billing_status
FROM (
  SELECT i.id AS invoice_id, i.member_id, i.currency, i.total_minor,
    coalesce((SELECT sum(a.amount_minor) FROM allocation a WHERE a.invoice_id = i.id), 0)::bigint AS allocated_minor,
    coalesce((SELECT sum(j.amount_minor) FROM adjustment j
      WHERE j.invoice_id = i.id AND j.kind = 'exemption' AND j.posted_at IS NOT NULL), 0)::bigint AS exempted_minor
  FROM invoice i WHERE i.status = 'issued'
) totals;--> statement-breakpoint

-- Events and certificates ------------------------------------------------------------------------

CREATE FUNCTION check_event() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  open_columns text[] := ARRAY['status', 'updated_at', 'zoom_meeting_id', 'cancelled_at', 'cancel_reason'];
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' OR NEW.approval_request_id IS NOT NULL THEN
      PERFORM refuse('a new event starts as a draft without an approval request');
    END IF;
    RETURN NEW;
  END IF;
  IF (OLD.status, NEW.status) NOT IN (
    ('draft', 'draft'), ('draft', 'published'), ('draft', 'cancelled'), ('published', 'published'),
    ('published', 'cancelled'), ('published', 'completed'), ('completed', 'completed')
  ) THEN
    PERFORM refuse('this event status change is not allowed');
  END IF;
  IF OLD.status = 'draft' THEN
    open_columns := open_columns || ARRAY['approval_request_id', 'published_at'];
  ELSE
    -- Practical details may still change after publication. The approved rules may not.
    open_columns := open_columns || ARRAY['description', 'host_name', 'starts_at', 'ends_at', 'time_zone', 'capacity'];
    IF OLD.attendance_minimum_minutes IS NULL THEN
      open_columns := open_columns || ARRAY['attendance_minimum_minutes'];
    END IF;
  END IF;
  IF (OLD.status <> 'draft' OR OLD.approval_request_id IS NOT NULL)
    AND to_jsonb(OLD) - open_columns IS DISTINCT FROM to_jsonb(NEW) - open_columns THEN
    PERFORM refuse('approved event details cannot be changed');
  END IF;
  IF NEW.approval_request_id IS DISTINCT FROM OLD.approval_request_id
    AND NEW.approval_request_id IS NOT NULL THEN
    PERFORM require_open_request(NEW.approval_request_id, 'event_publication');
  END IF;
  IF OLD.status = 'draft' AND NEW.status = 'published' THEN
    PERFORM require_approval(NEW.approval_request_id, 'event_publication');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER event_check BEFORE INSERT OR UPDATE ON "event"
  FOR EACH ROW EXECUTE FUNCTION check_event();--> statement-breakpoint

CREATE FUNCTION check_registration() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  target event;
BEGIN
  SELECT * INTO target FROM event WHERE id = NEW.event_id FOR UPDATE;
  IF target.status <> 'published' THEN
    PERFORM refuse('registration is open only for a published event');
  END IF;
  IF (SELECT count(*) FROM registration WHERE event_id = NEW.event_id AND status = 'registered')
    >= target.capacity THEN
    PERFORM refuse('the event is full');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER registration_check BEFORE INSERT ON "registration"
  FOR EACH ROW EXECUTE FUNCTION check_registration();--> statement-breakpoint

CREATE FUNCTION check_eligibility_decision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM registration r JOIN event e ON e.id = r.event_id
    WHERE r.id = NEW.registration_id AND r.status = 'registered'
      AND e.attendance_minimum_minutes = NEW.minimum_minutes
  ) THEN
    PERFORM refuse('eligibility needs the attendance rule set on the event');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER eligibility_decision_check BEFORE INSERT ON "eligibility_decision"
  FOR EACH ROW EXECUTE FUNCTION check_eligibility_decision();--> statement-breakpoint

CREATE FUNCTION check_certificate_batch() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM require_open_request(NEW.approval_request_id, 'certificate_release');
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER certificate_batch_check BEFORE INSERT ON "certificate_batch"
  FOR EACH ROW EXECUTE FUNCTION check_certificate_batch();--> statement-breakpoint

CREATE FUNCTION check_certificate_batch_item() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  batch certificate_batch;
BEGIN
  SELECT * INTO batch FROM certificate_batch WHERE id = NEW.batch_id;
  PERFORM require_open_request(batch.approval_request_id, 'certificate_release');
  IF NOT EXISTS (
    SELECT 1 FROM eligibility_decision d JOIN registration r ON r.id = d.registration_id
    WHERE d.id = NEW.decision_id AND r.event_id = batch.event_id AND d.outcome IN ('eligible', 'exception')
  ) THEN
    PERFORM refuse('only eligible people from this event can be listed');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER certificate_batch_item_check BEFORE INSERT ON "certificate_batch_item"
  FOR EACH ROW EXECUTE FUNCTION check_certificate_batch_item();--> statement-breakpoint

CREATE FUNCTION check_certificate() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  request uuid;
  listed_decision uuid;
BEGIN
  SELECT b.approval_request_id, i.decision_id INTO request, listed_decision
    FROM certificate_batch_item i JOIN certificate_batch b ON b.id = i.batch_id WHERE i.id = NEW.batch_item_id;
  PERFORM require_approval(request, 'certificate_release');
  IF listed_decision IS DISTINCT FROM (
    SELECT id FROM eligibility_decision WHERE registration_id = NEW.registration_id
    ORDER BY decided_at DESC, id DESC LIMIT 1
  ) THEN
    PERFORM refuse('eligibility was decided again after this list was made');
  END IF;
  IF NEW.replaces_certificate_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM certificate WHERE id = NEW.replaces_certificate_id
      AND registration_id = NEW.registration_id AND revoked_at IS NOT NULL
  ) THEN
    PERFORM refuse('only a revoked certificate of the same person can be replaced');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER certificate_check BEFORE INSERT ON "certificate"
  FOR EACH ROW EXECUTE FUNCTION check_certificate();--> statement-breakpoint

-- Governance -------------------------------------------------------------------------------------

CREATE FUNCTION check_minutes_version() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.approved_at IS NOT NULL THEN
      PERFORM refuse('minutes are approved only after a decision');
    END IF;
    IF NEW.approval_request_id IS NOT NULL THEN
      PERFORM require_open_request(NEW.approval_request_id, 'minutes');
    END IF;
  ELSIF NEW.approval_request_id IS DISTINCT FROM OLD.approval_request_id THEN
    PERFORM require_open_request(NEW.approval_request_id, 'minutes');
  END IF;
  IF NEW.approved_at IS NOT NULL THEN
    PERFORM require_approval(NEW.approval_request_id, 'minutes');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER minutes_version_check BEFORE INSERT OR UPDATE ON "minutes_version"
  FOR EACH ROW EXECUTE FUNCTION check_minutes_version();--> statement-breakpoint

CREATE FUNCTION check_decision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NEW.supersedes_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM decision WHERE id = NEW.supersedes_id AND reference = NEW.reference AND version = NEW.version - 1
  ) THEN
    PERFORM refuse('a decision can only follow its own previous version');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER decision_check BEFORE INSERT ON "decision"
  FOR EACH ROW EXECUTE FUNCTION check_decision();--> statement-breakpoint

-- Protection of recorded rows --------------------------------------------------------------------

DO $$
DECLARE
  target text;
  columns text;
BEGIN
  -- Never changed after they are written.
  FOREACH target IN ARRAY ARRAY[
    'approval_decision', 'chapter_status_change', 'affiliation_claim', 'global_status_check',
    'application_change', 'application_evidence', 'evidence_review', 'bank_statement', 'bank_entry',
    'payment_match', 'payment_match_line', 'payment', 'allocation', 'attendance_import',
    'eligibility_decision', 'certificate_batch', 'certificate_batch_item', 'decision'
  ] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION reject_change()',
      target || '_no_change', target);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION reject_change()',
      target || '_no_truncate', target);
  END LOOP;

  -- Only the listed columns may change. "?" means once.
  FOR target, columns IN VALUES
    ('member', '''user_id?'', ''chapter_id?'', ''full_name'', ''contact_email'', ''chapter_status'', ''updated_at'''),
    ('verified_global_id', '''ended_at?'', ''end_reason?'''),
    ('verified_credential', '''ended_at?'', ''end_reason?'''),
    ('application', '''member_id?'', ''status'', ''answers'', ''updated_at'''),
    ('membership_term', '''ended_early_on?'', ''end_reason?'''),
    ('approval_request', '''withdrawn_at?'''),
    ('stored_file', '''scan_status'', ''removed_at?'', ''remove_reason?'''),
    ('notification', '''status'', ''settled_at'''),
    ('payment_attempt', '''status'', ''settled_at'''),
    ('provider_event', '''outcome'', ''processed_at'''),
    ('adjustment', '''posted_at?'', ''posted_by?'', ''external_reference?'''),
    ('receipt', '''file_id?'''),
    ('settlement', '''bank_entry_id?'', ''reconciled_at?'', ''reconciled_by?'''),
    ('settlement_line', '''payment_id?'''),
    ('registration', '''full_name'', ''status'', ''provider_registrant_id?'', ''cancelled_at?'''),
    ('attendance_entry', '''registration_id'', ''matched_by'', ''match_reason'''),
    ('certificate', '''file_id?'', ''revoked_at?'', ''revoked_by?'', ''revoke_reason?'''),
    ('minutes_version', '''approval_request_id?'', ''approved_at?''')
  LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION guard_row(%s)',
      target || '_guard', target, columns);
  END LOOP;

  -- Kept for good. A record is ended, voided or withdrawn instead of deleted.
  FOREACH target IN ARRAY ARRAY[
    'member', 'verified_global_id', 'verified_credential', 'application', 'membership_term',
    'approval_request', 'fee_schedule', 'invoice', 'payment_attempt', 'provider_event', 'adjustment', 'receipt',
    'settlement', 'settlement_line', 'registration', 'attendance_entry', 'certificate', 'minutes',
    'minutes_version', 'event'
  ] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION reject_change()',
      target || '_no_delete', target);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION reject_change()',
      target || '_no_truncate', target);
  END LOOP;
END;
$$;
