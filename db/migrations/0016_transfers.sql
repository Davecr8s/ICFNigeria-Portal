CREATE SEQUENCE "public"."evidence_number" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE SEQUENCE "public"."transfer_number" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "bank_entry_mark" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bank_entry_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"marked_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"ended_by" text,
	"end_reason" text,
	CONSTRAINT "bank_entry_mark_end" CHECK (num_nonnulls("bank_entry_mark"."ended_at", "bank_entry_mark"."ended_by", "bank_entry_mark"."end_reason") in (0, 3))
);
--> statement-breakpoint
CREATE TABLE "payment_match_evidence" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"match_id" uuid NOT NULL,
	"evidence_id" uuid NOT NULL,
	CONSTRAINT "payment_match_evidence_once" UNIQUE("match_id","evidence_id")
);
--> statement-breakpoint
CREATE TABLE "transfer_assignment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bank_entry_id" uuid NOT NULL,
	"assigned_to" text NOT NULL,
	"assigned_by" text NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transfer_evidence" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"kind" text NOT NULL,
	"file_id" uuid NOT NULL,
	"payer_name" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"paid_on" date NOT NULL,
	"bank_reference" text,
	"note" text,
	"replaces_id" uuid,
	"added_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transfer_evidence_reference_unique" UNIQUE("reference"),
	CONSTRAINT "transfer_evidence_file_id_unique" UNIQUE("file_id"),
	CONSTRAINT "transfer_evidence_replaces_id_unique" UNIQUE("replaces_id"),
	CONSTRAINT "transfer_evidence_kind" CHECK ("transfer_evidence"."kind" in ('transfer_slip', 'payer_letter', 'bank_advice', 'other')),
	CONSTRAINT "transfer_evidence_currency" CHECK ("transfer_evidence"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "transfer_evidence_amount" CHECK ("transfer_evidence"."amount_minor" > 0)
);
--> statement-breakpoint
ALTER TABLE "role_assignment" DROP CONSTRAINT "role_assignment_known_role";--> statement-breakpoint
ALTER TABLE "approval_decision" DROP CONSTRAINT "approval_decision_role";--> statement-breakpoint
ALTER TABLE "stored_file" DROP CONSTRAINT "stored_file_kind";--> statement-breakpoint
ALTER TABLE "access_request" DROP CONSTRAINT "access_request_role";--> statement-breakpoint
ALTER TABLE "bank_statement" ADD COLUMN "lines" integer;--> statement-breakpoint
ALTER TABLE "bank_statement" ADD COLUMN "already_known" integer;--> statement-breakpoint
ALTER TABLE "payment_match" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "payment_match" ADD COLUMN "payer_kind" text;--> statement-breakpoint
ALTER TABLE "payment_match" ADD COLUMN "payer_name" text;--> statement-breakpoint
ALTER TABLE "payment_match" ADD COLUMN "credit_minor" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "payment_match" ADD COLUMN "duplicate_note" text;--> statement-breakpoint
ALTER TABLE "bank_entry_mark" ADD CONSTRAINT "bank_entry_mark_bank_entry_id_bank_entry_id_fk" FOREIGN KEY ("bank_entry_id") REFERENCES "public"."bank_entry"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_entry_mark" ADD CONSTRAINT "bank_entry_mark_marked_by_user_id_fk" FOREIGN KEY ("marked_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bank_entry_mark" ADD CONSTRAINT "bank_entry_mark_ended_by_user_id_fk" FOREIGN KEY ("ended_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_match_evidence" ADD CONSTRAINT "payment_match_evidence_match_id_payment_match_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."payment_match"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_match_evidence" ADD CONSTRAINT "payment_match_evidence_evidence_id_transfer_evidence_id_fk" FOREIGN KEY ("evidence_id") REFERENCES "public"."transfer_evidence"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_assignment" ADD CONSTRAINT "transfer_assignment_bank_entry_id_bank_entry_id_fk" FOREIGN KEY ("bank_entry_id") REFERENCES "public"."bank_entry"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_assignment" ADD CONSTRAINT "transfer_assignment_assigned_to_user_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_assignment" ADD CONSTRAINT "transfer_assignment_assigned_by_user_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_evidence" ADD CONSTRAINT "transfer_evidence_file_id_stored_file_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_evidence" ADD CONSTRAINT "transfer_evidence_replaces_id_transfer_evidence_id_fk" FOREIGN KEY ("replaces_id") REFERENCES "public"."transfer_evidence"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_evidence" ADD CONSTRAINT "transfer_evidence_added_by_user_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bank_entry_mark_one_open" ON "bank_entry_mark" USING btree ("bank_entry_id") WHERE "bank_entry_mark"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "payment_match_evidence_idx" ON "payment_match_evidence" USING btree ("evidence_id");--> statement-breakpoint
CREATE INDEX "transfer_assignment_entry_idx" ON "transfer_assignment" USING btree ("bank_entry_id","created_at");--> statement-breakpoint
ALTER TABLE "payment_match" ADD CONSTRAINT "payment_match_version" UNIQUE("bank_entry_id","version");--> statement-breakpoint
ALTER TABLE "role_assignment" ADD CONSTRAINT "role_assignment_known_role" CHECK ("role_assignment"."role" in ('applicant', 'member', 'membership_director', 'membership_support', 'finance_director', 'finance_support', 'education_director', 'education_team', 'president', 'vice_president', 'board_member', 'secretary', 'it_admin'));--> statement-breakpoint
ALTER TABLE "approval_decision" ADD CONSTRAINT "approval_decision_role" CHECK ("approval_decision"."acting_role" in ('applicant', 'member', 'membership_director', 'membership_support', 'finance_director', 'finance_support', 'education_director', 'education_team', 'president', 'vice_president', 'board_member', 'secretary', 'it_admin'));--> statement-breakpoint
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_kind" CHECK ("stored_file"."kind" in ('credential', 'headshot', 'minutes', 'finance_evidence', 'receipt', 'certificate', 'import_source', 'bank_statement'));--> statement-breakpoint
ALTER TABLE "access_request" ADD CONSTRAINT "access_request_role" CHECK ("access_request"."role" in ('applicant', 'member', 'membership_director', 'membership_support', 'finance_director', 'finance_support', 'education_director', 'education_team', 'president', 'vice_president', 'board_member', 'secretary', 'it_admin'));--> statement-breakpoint
ALTER TABLE "payment_match" ADD CONSTRAINT "payment_match_credit" CHECK ("payment_match"."credit_minor" >= 0);--> statement-breakpoint
ALTER TABLE "payment_match" ADD CONSTRAINT "payment_match_payer" CHECK (num_nonnulls("payment_match"."payer_kind", "payment_match"."payer_name") in (0, 2));--> statement-breakpoint
ALTER TABLE "payment_match" ADD CONSTRAINT "payment_match_payer_kind" CHECK ("payment_match"."payer_kind" in ('person', 'organisation'));--> statement-breakpoint

-- Hand-written rules. They use the shared functions from migrations 0003 and 0015.

-- What a bank line may be mistaken for -----------------------------------------------------------

-- Another line looks like the same money: the same day, amount and words, or the same bank reference.
CREATE FUNCTION bank_entry_lookalike(entry uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM bank_entry a JOIN bank_entry b ON b.id <> a.id AND b.currency = a.currency AND b.amount_minor > 0
    WHERE a.id = entry AND (
      (b.booked_on = a.booked_on AND b.amount_minor = a.amount_minor AND lower(b.narration) = lower(a.narration)
        AND upper(coalesce(b.bank_reference, '')) = upper(coalesce(a.bank_reference, '')))
      OR upper(b.bank_reference) = upper(a.bank_reference)));
$$;--> statement-breakpoint

-- The online payment that the bank's own words name. A failed or expired one took no money.
CREATE FUNCTION bank_entry_online(entry uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT a.provider_reference FROM payment_attempt a JOIN bank_entry b ON b.id = entry
  WHERE a.status NOT IN ('failed', 'expired')
    AND strpos(upper(b.narration || ' ' || coalesce(b.bank_reference, '')), upper(a.provider_reference)) > 0
  LIMIT 1;
$$;--> statement-breakpoint

-- Matches ----------------------------------------------------------------------------------------

-- Replaces the version of migration 0003. New: one open match for each transfer, versions in order, no payout of the
-- provider, no online payment, and a written answer when another line looks the same.
CREATE OR REPLACE FUNCTION check_payment_match() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM bank_entry WHERE id = NEW.bank_entry_id AND amount_minor > 0 FOR UPDATE;
  IF NOT FOUND OR EXISTS (SELECT 1 FROM payment WHERE bank_entry_id = NEW.bank_entry_id)
    OR EXISTS (SELECT 1 FROM settlement WHERE bank_entry_id = NEW.bank_entry_id)
    OR EXISTS (SELECT 1 FROM bank_entry_mark WHERE bank_entry_id = NEW.bank_entry_id AND ended_at IS NULL) THEN
    PERFORM refuse('only an unused incoming bank entry can be matched');
  END IF;
  IF EXISTS (SELECT 1 FROM payment_match m WHERE m.bank_entry_id = NEW.bank_entry_id
    AND request_alive(m.approval_request_id)) THEN
    PERFORM refuse('this transfer already has an open match');
  END IF;
  IF NEW.version <> 1 + coalesce((SELECT max(version) FROM payment_match WHERE bank_entry_id = NEW.bank_entry_id), 0) THEN
    PERFORM refuse('the versions of a match follow each other');
  END IF;
  IF bank_entry_online(NEW.bank_entry_id) IS NOT NULL THEN
    PERFORM refuse('this bank entry belongs to an online payment');
  END IF;
  IF NEW.duplicate_note IS NULL AND bank_entry_lookalike(NEW.bank_entry_id) THEN
    PERFORM refuse('another bank entry looks the same, so the match must say why it is not');
  END IF;
  PERFORM require_open_request(NEW.approval_request_id, 'payment_match');
  RETURN NEW;
END;
$$;--> statement-breakpoint

-- Replaces the version of migration 0003. New: the credit counts, and nobody proposes their own invoice.
CREATE OR REPLACE FUNCTION check_payment_match_line() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  request uuid;
  available bigint;
BEGIN
  SELECT m.approval_request_id, b.amount_minor - m.credit_minor INTO request, available
    FROM payment_match m JOIN bank_entry b ON b.id = m.bank_entry_id WHERE m.id = NEW.match_id;
  PERFORM require_open_request(request, 'payment_match');
  IF NEW.amount_minor + coalesce(
    (SELECT sum(amount_minor) FROM payment_match_line WHERE match_id = NEW.match_id), 0) > available THEN
    PERFORM refuse('a match cannot exceed the bank entry');
  END IF;
  IF EXISTS (SELECT 1 FROM invoice i JOIN member m ON m.id = i.member_id WHERE i.id = NEW.invoice_id
    AND m.user_id = (SELECT requested_by FROM approval_request WHERE id = request)) THEN
    PERFORM refuse('a person cannot match a transfer to their own invoice');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

CREATE FUNCTION check_payment_match_evidence() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM require_open_request((SELECT approval_request_id FROM payment_match WHERE id = NEW.match_id), 'payment_match');
  IF EXISTS (SELECT 1 FROM transfer_evidence WHERE replaces_id = NEW.evidence_id) THEN
    PERFORM refuse('this evidence was replaced by a newer version');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER payment_match_evidence_check BEFORE INSERT ON payment_match_evidence
  FOR EACH ROW EXECUTE FUNCTION check_payment_match_evidence();--> statement-breakpoint

CREATE FUNCTION check_transfer_evidence() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM stored_file WHERE id = NEW.file_id AND kind = 'finance_evidence'
    AND scan_status <> 'rejected' AND removed_at IS NULL) THEN
    PERFORM refuse('evidence needs a financial file');
  END IF;
  IF NEW.replaces_id = NEW.id THEN
    PERFORM refuse('evidence cannot replace itself');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER transfer_evidence_check BEFORE INSERT ON transfer_evidence
  FOR EACH ROW EXECUTE FUNCTION check_transfer_evidence();--> statement-breakpoint

-- Runs after approval_decision_check, because triggers run in the order of their names. DRAFT until D08: the Finance
-- Director and the President, two people, and neither of them for their own invoice.
CREATE FUNCTION check_transfer_decision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF (SELECT kind FROM approval_request WHERE id = NEW.request_id) <> 'payment_match' THEN
    RETURN NEW;
  END IF;
  IF NEW.acting_role NOT IN ('finance_director', 'president') THEN
    PERFORM refuse('only the Finance Director and the President decide on a transfer');
  END IF;
  IF EXISTS (
    SELECT 1 FROM payment_match pm JOIN payment_match_line l ON l.match_id = pm.id
    JOIN invoice i ON i.id = l.invoice_id JOIN member m ON m.id = i.member_id
    WHERE pm.approval_request_id = NEW.request_id AND m.user_id = NEW.decided_by
  ) THEN
    PERFORM refuse('a person cannot decide on a transfer for their own invoice');
  END IF;
  IF NEW.decision = 'approved' AND EXISTS (
    SELECT 1 FROM payment_match pm JOIN payment_match_evidence pe ON pe.match_id = pm.id
    JOIN transfer_evidence e ON e.id = pe.evidence_id JOIN stored_file f ON f.id = e.file_id
    WHERE pm.approval_request_id = NEW.request_id AND (f.scan_status <> 'clean' OR f.removed_at IS NOT NULL
      OR EXISTS (SELECT 1 FROM transfer_evidence newer WHERE newer.replaces_id = e.id))
  ) THEN
    PERFORM refuse('the evidence changed or cannot be opened');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER approval_decision_transfer BEFORE INSERT ON approval_decision
  FOR EACH ROW EXECUTE FUNCTION check_transfer_decision();--> statement-breakpoint

-- Posting ----------------------------------------------------------------------------------------

-- Replaces the version of migration 0003. New for a matched transfer: a payer, evidence that is still the newest,
-- shares and credit that equal the transfer, and no share that its invoice does not need today.
CREATE OR REPLACE FUNCTION check_payment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  attempt payment_attempt;
  entry bank_entry;
  found_match payment_match;
  share payment_match_line;
  owed bigint;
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
    OR EXISTS (SELECT 1 FROM settlement WHERE bank_entry_id = NEW.bank_entry_id)
    OR EXISTS (SELECT 1 FROM bank_entry_mark WHERE bank_entry_id = NEW.bank_entry_id AND ended_at IS NULL) THEN
    PERFORM refuse('the payment does not agree with an unused bank entry');
  END IF;
  IF bank_entry_online(NEW.bank_entry_id) IS NOT NULL THEN
    PERFORM refuse('this bank entry belongs to an online payment');
  END IF;
  IF NEW.match_id IS NULL THEN
    IF EXISTS (SELECT 1 FROM payment_match WHERE bank_entry_id = NEW.bank_entry_id) THEN
      PERFORM refuse('this bank entry needs an approved match');
    END IF;
    RETURN NEW;
  END IF;
  SELECT * INTO found_match FROM payment_match WHERE id = NEW.match_id;
  IF found_match.bank_entry_id IS DISTINCT FROM NEW.bank_entry_id THEN
    PERFORM refuse('the match belongs to another bank entry');
  END IF;
  PERFORM require_approval(found_match.approval_request_id, 'payment_match');
  IF found_match.payer_name IS NULL OR NOT EXISTS (
    SELECT 1 FROM payment_match_evidence WHERE match_id = NEW.match_id
  ) OR EXISTS (
    SELECT 1 FROM payment_match_evidence pe JOIN transfer_evidence newer ON newer.replaces_id = pe.evidence_id
    WHERE pe.match_id = NEW.match_id
  ) THEN
    PERFORM refuse('a match needs its payer and its newest evidence');
  END IF;
  IF found_match.credit_minor + coalesce(
    (SELECT sum(amount_minor) FROM payment_match_line WHERE match_id = NEW.match_id), 0) <> NEW.amount_minor
    OR NOT EXISTS (SELECT 1 FROM payment_match_line WHERE match_id = NEW.match_id) THEN
    PERFORM refuse('the shares and the credit must equal the transfer');
  END IF;
  FOR share IN SELECT * FROM payment_match_line WHERE match_id = NEW.match_id ORDER BY invoice_id LOOP
    PERFORM 1 FROM invoice WHERE id = share.invoice_id FOR UPDATE;
    SELECT balance_minor INTO owed FROM invoice_balance WHERE invoice_id = share.invoice_id;
    IF owed IS NULL OR share.amount_minor > owed THEN
      PERFORM refuse('a share is more than its invoice owes');
    ELSIF share.amount_minor < owed AND NOT EXISTS (SELECT 1 FROM instalment_plan
      WHERE invoice_id = share.invoice_id AND approved_at IS NOT NULL AND ended_at IS NULL) THEN
      PERFORM refuse('paying a part needs approved instalments');
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;--> statement-breakpoint

-- Checked at commit: every approved share is on its invoice. Nobody can record one half of a split.
CREATE FUNCTION check_transfer_done() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM payment_match_line l WHERE l.match_id = NEW.match_id AND l.amount_minor IS DISTINCT FROM (
      SELECT sum(a.amount_minor) FROM allocation a
      WHERE a.payment_id = NEW.id AND a.invoice_id = l.invoice_id AND a.amount_minor > 0 AND a.reversal_of_id IS NULL)
  ) THEN
    PERFORM refuse('every approved share of a transfer is recorded together');
  END IF;
  RETURN NULL;
END;
$$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER payment_transfer_done AFTER INSERT ON payment DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW WHEN (NEW.match_id IS NOT NULL) EXECUTE FUNCTION check_transfer_done();--> statement-breakpoint

-- Payouts and assignments ------------------------------------------------------------------------

CREATE FUNCTION check_bank_entry_mark() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM 1 FROM bank_entry WHERE id = NEW.bank_entry_id AND amount_minor > 0 FOR UPDATE;
    IF NOT FOUND OR NEW.ended_at IS NOT NULL OR EXISTS (SELECT 1 FROM payment WHERE bank_entry_id = NEW.bank_entry_id)
      OR EXISTS (SELECT 1 FROM payment_match m WHERE m.bank_entry_id = NEW.bank_entry_id
        AND request_alive(m.approval_request_id)) THEN
      PERFORM refuse('only an unused incoming bank entry can be marked as a payout');
    END IF;
  ELSIF EXISTS (SELECT 1 FROM settlement WHERE bank_entry_id = NEW.bank_entry_id) THEN
    PERFORM refuse('this bank entry is a reconciled payout');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER bank_entry_mark_check BEFORE INSERT OR UPDATE ON bank_entry_mark
  FOR EACH ROW EXECUTE FUNCTION check_bank_entry_mark();--> statement-breakpoint
CREATE TRIGGER bank_entry_mark_guard BEFORE UPDATE ON bank_entry_mark FOR EACH ROW EXECUTE FUNCTION guard_row(
  'ended_at?', 'ended_by?', 'end_reason?');--> statement-breakpoint

-- Protection of the new rows ---------------------------------------------------------------------

DO $$
DECLARE
  target text;
BEGIN
  FOREACH target IN ARRAY ARRAY['transfer_evidence', 'payment_match_evidence', 'transfer_assignment'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION reject_change()',
      target || '_no_change', target);
  END LOOP;
  FOREACH target IN ARRAY ARRAY['transfer_evidence', 'payment_match_evidence', 'transfer_assignment', 'bank_entry_mark'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION reject_change()',
      target || '_no_delete', target);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION reject_change()',
      target || '_no_truncate', target);
  END LOOP;
END;
$$;
