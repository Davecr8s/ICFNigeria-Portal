CREATE TABLE "difference_explanation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"line_id" uuid,
	"payment_id" uuid,
	"settlement_id" uuid,
	"bank_entry_id" uuid,
	"evidence" text NOT NULL,
	"evidence_file_id" uuid,
	"approval_request_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"agreed_at" timestamp with time zone,
	CONSTRAINT "difference_explanation_approval_request_id_unique" UNIQUE("approval_request_id"),
	CONSTRAINT "difference_explanation_kind" CHECK ("difference_explanation"."kind" in ('payment_unknown', 'payment_amount', 'payment_day', 'return_unknown', 'return_amount', 'other_line', 'payment_missing', 'payout_missing', 'bank_unknown')),
	CONSTRAINT "difference_explanation_target" CHECK (num_nonnulls("difference_explanation"."line_id", "difference_explanation"."payment_id", "difference_explanation"."settlement_id", "difference_explanation"."bank_entry_id") = 1 and case "difference_explanation"."kind" when 'payment_missing' then "difference_explanation"."payment_id" is not null when 'payout_missing' then "difference_explanation"."settlement_id" is not null when 'bank_unknown' then "difference_explanation"."bank_entry_id" is not null else "difference_explanation"."line_id" is not null end)
);
--> statement-breakpoint
CREATE TABLE "statement_layout" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_label" text NOT NULL,
	"date_column" text NOT NULL,
	"description_column" text NOT NULL,
	"reference_column" text,
	"money_in_column" text,
	"money_out_column" text,
	"amount_column" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "statement_layout_amounts" CHECK (("statement_layout"."amount_column" is null and num_nonnulls("statement_layout"."money_in_column", "statement_layout"."money_out_column") = 2) or ("statement_layout"."amount_column" is not null and num_nonnulls("statement_layout"."money_in_column", "statement_layout"."money_out_column") = 0))
);
--> statement-breakpoint
ALTER TABLE "settlement_line" DROP CONSTRAINT "settlement_line_reference";--> statement-breakpoint
ALTER TABLE "approval_request" DROP CONSTRAINT "approval_request_kind";--> statement-breakpoint
ALTER TABLE "stored_file" DROP CONSTRAINT "stored_file_kind";--> statement-breakpoint
ALTER TABLE "bank_statement" ADD COLUMN "layout_id" uuid;--> statement-breakpoint
ALTER TABLE "receipt" ADD COLUMN "balance_minor" bigint;--> statement-breakpoint
ALTER TABLE "receipt" ADD COLUMN "currency" text;--> statement-breakpoint
ALTER TABLE "settlement" ADD COLUMN "file_id" uuid;--> statement-breakpoint
ALTER TABLE "settlement" ADD COLUMN "file_sha256" text;--> statement-breakpoint
ALTER TABLE "settlement" ADD COLUMN "imported_by" text;--> statement-breakpoint
ALTER TABLE "settlement_line" ADD COLUMN "kind" text DEFAULT 'payment' NOT NULL;--> statement-breakpoint
ALTER TABLE "settlement_line" ADD COLUMN "line_number" integer;--> statement-breakpoint
ALTER TABLE "settlement_line" ADD COLUMN "paid_on" date;--> statement-breakpoint
ALTER TABLE "difference_explanation" ADD CONSTRAINT "difference_explanation_line_id_settlement_line_id_fk" FOREIGN KEY ("line_id") REFERENCES "public"."settlement_line"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "difference_explanation" ADD CONSTRAINT "difference_explanation_payment_id_payment_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "difference_explanation" ADD CONSTRAINT "difference_explanation_settlement_id_settlement_id_fk" FOREIGN KEY ("settlement_id") REFERENCES "public"."settlement"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "difference_explanation" ADD CONSTRAINT "difference_explanation_bank_entry_id_bank_entry_id_fk" FOREIGN KEY ("bank_entry_id") REFERENCES "public"."bank_entry"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "difference_explanation" ADD CONSTRAINT "difference_explanation_evidence_file_id_stored_file_id_fk" FOREIGN KEY ("evidence_file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "difference_explanation" ADD CONSTRAINT "difference_explanation_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "statement_layout" ADD CONSTRAINT "statement_layout_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "difference_explanation_line_idx" ON "difference_explanation" USING btree ("line_id");--> statement-breakpoint
CREATE INDEX "difference_explanation_payment_idx" ON "difference_explanation" USING btree ("payment_id");--> statement-breakpoint
CREATE INDEX "statement_layout_account_idx" ON "statement_layout" USING btree ("account_label","created_at");--> statement-breakpoint
ALTER TABLE "bank_statement" ADD CONSTRAINT "bank_statement_layout_id_statement_layout_id_fk" FOREIGN KEY ("layout_id") REFERENCES "public"."statement_layout"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement" ADD CONSTRAINT "settlement_file_id_stored_file_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement" ADD CONSTRAINT "settlement_imported_by_user_id_fk" FOREIGN KEY ("imported_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "settlement_line_provider_idx" ON "settlement_line" USING btree ("provider_reference");--> statement-breakpoint
ALTER TABLE "settlement" ADD CONSTRAINT "settlement_file_id_unique" UNIQUE("file_id");--> statement-breakpoint
ALTER TABLE "settlement" ADD CONSTRAINT "settlement_file_sha256_unique" UNIQUE("file_sha256");--> statement-breakpoint
ALTER TABLE "settlement_line" ADD CONSTRAINT "settlement_line_once" UNIQUE("settlement_id","kind","provider_reference");--> statement-breakpoint
ALTER TABLE "approval_request" ADD CONSTRAINT "approval_request_kind" CHECK ("approval_request"."kind" in ('fee_schedule', 'payment_match', 'adjustment', 'event_publication', 'certificate_release', 'minutes', 'access_change', 'member_change', 'renewal_cycle', 'instalment_plan', 'finance_exception', 'finance_difference'));--> statement-breakpoint
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_kind" CHECK ("stored_file"."kind" in ('credential', 'headshot', 'minutes', 'finance_evidence', 'receipt', 'certificate', 'import_source', 'bank_statement', 'payout_report'));--> statement-breakpoint
ALTER TABLE "receipt" ADD CONSTRAINT "receipt_balance" CHECK (num_nonnulls("receipt"."balance_minor", "receipt"."currency") in (0, 2));--> statement-breakpoint
ALTER TABLE "settlement" ADD CONSTRAINT "settlement_file" CHECK (num_nonnulls("settlement"."file_id", "settlement"."file_sha256", "settlement"."imported_by") in (0, 3));--> statement-breakpoint
ALTER TABLE "settlement_line" ADD CONSTRAINT "settlement_line_kind" CHECK ("settlement_line"."kind" in ('payment', 'refund', 'dispute', 'other'));--> statement-breakpoint
ALTER TABLE "settlement_line" ADD CONSTRAINT "settlement_line_direction" CHECK (("settlement_line"."kind" = 'payment' and "settlement_line"."gross_minor" > 0) or ("settlement_line"."kind" in ('refund', 'dispute') and "settlement_line"."gross_minor" < 0) or "settlement_line"."kind" = 'other');--> statement-breakpoint
ALTER TABLE "settlement_line" ADD CONSTRAINT "settlement_line_payment" CHECK ("settlement_line"."payment_id" is null or "settlement_line"."kind" = 'payment');--> statement-breakpoint

-- Hand-written rules. They use the shared functions from migrations 0003 and 0015.

-- Receipts ---------------------------------------------------------------------------------------

-- Replaces the version of migration 0003. New: the balance on a receipt is the balance at that moment.
CREATE OR REPLACE FUNCTION check_receipt() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  share allocation;
BEGIN
  SELECT * INTO share FROM allocation WHERE id = NEW.allocation_id AND amount_minor > 0;
  IF NOT FOUND THEN
    PERFORM refuse('a receipt needs money applied to an invoice');
  END IF;
  IF NEW.balance_minor IS NOT NULL AND NOT EXISTS (SELECT 1 FROM invoice_balance WHERE invoice_id = share.invoice_id
    AND balance_minor = NEW.balance_minor AND currency = NEW.currency) THEN
    PERFORM refuse('the balance on a receipt is the balance of its invoice');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

-- Payouts ----------------------------------------------------------------------------------------

-- What each line agrees with. A payment is known by the provider's own reference, never by its amount alone. The day
-- may be the day in Lagos or the day in UTC, because a report does not say which one it uses.
CREATE VIEW "payout_line_check" AS
SELECT l.id AS line_id, l.settlement_id, p.id AS payment_id, j.id AS adjustment_id,
  CASE
    WHEN l.kind = 'other' THEN 'other_line'
    WHEN l.kind IN ('refund', 'dispute') THEN CASE
      WHEN j.id IS NULL THEN 'return_unknown'
      WHEN j.amount_minor <> -l.gross_minor OR j.currency <> l.currency THEN 'return_amount' END
    WHEN p.id IS NULL THEN 'payment_unknown'
    WHEN p.amount_minor <> l.gross_minor OR p.currency <> l.currency THEN 'payment_amount'
    WHEN l.paid_on NOT IN ((p.paid_at AT TIME ZONE 'Africa/Lagos')::date, (p.paid_at AT TIME ZONE 'UTC')::date)
      THEN 'payment_day'
  END AS finding
FROM settlement_line l
JOIN settlement s ON s.id = l.settlement_id
LEFT JOIN payment p ON p.id = coalesce(l.payment_id, (SELECT known.id FROM payment known
  WHERE l.kind = 'payment' AND known.channel = 'gateway' AND known.provider = s.provider
    AND known.external_reference = l.provider_reference))
LEFT JOIN adjustment j ON j.external_reference = l.provider_reference AND j.posted_at IS NOT NULL
  AND j.kind = CASE l.kind WHEN 'refund' THEN 'refund' WHEN 'dispute' THEN 'chargeback' END;--> statement-breakpoint

-- A confirmed payment is not yet money in the bank. Only the bank's own line shows that: the transfer itself, or the
-- line of an agreed payout.
CREATE VIEW "payment_settlement" AS
SELECT p.id AS payment_id,
  CASE
    WHEN p.bank_entry_id IS NOT NULL THEN 'in_bank'
    WHEN c.line_id IS NULL THEN 'not_paid_out'
    WHEN c.finding = 'payment_amount' THEN 'differs'
    WHEN s.bank_entry_id IS NOT NULL THEN 'in_bank'
    ELSE 'paid_out'
  END AS state,
  c.line_id, c.settlement_id, coalesce(p.bank_entry_id, s.bank_entry_id) AS bank_entry_id
FROM payment p
LEFT JOIN payout_line_check c ON c.payment_id = p.id
LEFT JOIN settlement s ON s.id = c.settlement_id;--> statement-breakpoint

-- Replaces the version of migration 0003. New: a match that was sent back or withdrawn no longer blocks a payout.
CREATE OR REPLACE FUNCTION check_settlement() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  entry_minor bigint;
BEGIN
  IF NEW.bank_entry_id IS NOT NULL THEN
    SELECT amount_minor INTO entry_minor FROM bank_entry WHERE id = NEW.bank_entry_id FOR UPDATE;
    IF entry_minor IS DISTINCT FROM NEW.net_minor
      OR EXISTS (SELECT 1 FROM payment WHERE bank_entry_id = NEW.bank_entry_id)
      OR EXISTS (SELECT 1 FROM payment_match m WHERE m.bank_entry_id = NEW.bank_entry_id
        AND request_alive(m.approval_request_id)) THEN
      PERFORM refuse('the settlement does not agree with an unused bank entry');
    END IF;
  END IF;
  IF TG_OP = 'INSERT' AND NEW.file_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM stored_file f WHERE f.id = NEW.file_id
    AND f.kind = 'payout_report' AND f.scan_status = 'clean' AND f.removed_at IS NULL AND f.sha256 = NEW.file_sha256) THEN
    PERFORM refuse('a payout needs its checked report');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

-- One line of a provider counts once, in whichever report it comes. A line is linked only to the payment it names.
CREATE FUNCTION check_settlement_line() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  payout settlement;
BEGIN
  SELECT * INTO payout FROM settlement WHERE id = NEW.settlement_id;
  IF payout.file_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    PERFORM pg_advisory_xact_lock(72419013);
    IF EXISTS (SELECT 1 FROM settlement_line l JOIN settlement s ON s.id = l.settlement_id
      WHERE s.provider = payout.provider AND l.kind = NEW.kind AND l.provider_reference = NEW.provider_reference) THEN
      PERFORM refuse('this payout line was already counted');
    END IF;
  END IF;
  IF NEW.payment_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM payment WHERE id = NEW.payment_id AND channel = 'gateway'
    AND provider = payout.provider AND external_reference = NEW.provider_reference AND amount_minor = NEW.gross_minor) THEN
    PERFORM refuse('a payout line belongs only to the payment it names');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER settlement_line_check BEFORE INSERT OR UPDATE ON settlement_line
  FOR EACH ROW EXECUTE FUNCTION check_settlement_line();--> statement-breakpoint

-- Checked at commit: the lines add up to the payout, so no line can be added or left out later.
CREATE FUNCTION check_settlement_total() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  payout settlement;
  gross bigint;
  deduction bigint;
BEGIN
  SELECT * INTO payout FROM settlement
    WHERE id = CASE TG_TABLE_NAME WHEN 'settlement' THEN NEW.id ELSE (to_jsonb(NEW) ->> 'settlement_id')::uuid END;
  IF payout.file_id IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT sum(gross_minor), sum(deduction_minor) INTO gross, deduction FROM settlement_line
    WHERE settlement_id = payout.id;
  IF (gross, deduction) IS DISTINCT FROM (payout.gross_minor, payout.deduction_minor) THEN
    PERFORM refuse('the lines do not add up to the payout');
  END IF;
  RETURN NULL;
END;
$$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER settlement_total AFTER INSERT ON settlement DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_settlement_total();--> statement-breakpoint
CREATE CONSTRAINT TRIGGER settlement_line_total AFTER INSERT ON settlement_line DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_settlement_total();--> statement-breakpoint

-- Differences ------------------------------------------------------------------------------------

-- The accounts of the people whose invoices a payment is for.
CREATE FUNCTION payment_people(paid uuid) RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT m.user_id FROM member m JOIN invoice i ON i.member_id = m.id WHERE m.user_id IS NOT NULL AND (
    i.id IN (SELECT invoice_id FROM allocation WHERE payment_id = paid)
    OR i.id = (SELECT a.invoice_id FROM payment p JOIN payment_attempt a ON a.id = p.attempt_id WHERE p.id = paid));
$$;--> statement-breakpoint

CREATE FUNCTION check_difference_explanation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  paid uuid := coalesce(NEW.payment_id, (SELECT coalesce(c.payment_id, j.payment_id) FROM payout_line_check c
    LEFT JOIN adjustment j ON j.id = c.adjustment_id WHERE c.line_id = NEW.line_id));
BEGIN
  IF EXISTS (SELECT 1 FROM payment_people(paid) person WHERE person IN (
    SELECT requested_by FROM approval_request WHERE id = NEW.approval_request_id
    UNION SELECT decided_by FROM approval_decision WHERE request_id = NEW.approval_request_id)) THEN
    PERFORM refuse('a person cannot explain a difference about their own payment');
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.agreed_at IS NOT NULL THEN
      PERFORM refuse('a difference is explained only after approval');
    END IF;
    PERFORM require_open_request(NEW.approval_request_id, 'finance_difference');
    PERFORM pg_advisory_xact_lock(72419014,
      hashtext(coalesce(NEW.line_id, NEW.payment_id, NEW.settlement_id, NEW.bank_entry_id)::text));
    IF EXISTS (SELECT 1 FROM difference_explanation e WHERE e.kind = NEW.kind
      AND coalesce(e.line_id, e.payment_id, e.settlement_id, e.bank_entry_id)
        = coalesce(NEW.line_id, NEW.payment_id, NEW.settlement_id, NEW.bank_entry_id)
      AND request_alive(e.approval_request_id)) THEN
      PERFORM refuse('someone already explained this difference');
    END IF;
  ELSIF NEW.agreed_at IS NOT NULL AND OLD.agreed_at IS NULL THEN
    PERFORM require_approval(NEW.approval_request_id, 'finance_difference');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER difference_explanation_check BEFORE INSERT OR UPDATE ON difference_explanation
  FOR EACH ROW EXECUTE FUNCTION check_difference_explanation();--> statement-breakpoint
CREATE TRIGGER difference_explanation_guard BEFORE UPDATE ON difference_explanation
  FOR EACH ROW EXECUTE FUNCTION guard_row('agreed_at?');--> statement-breakpoint

-- Protection of the new rows ---------------------------------------------------------------------

CREATE TRIGGER statement_layout_no_change BEFORE UPDATE ON statement_layout
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
DO $$
DECLARE
  target text;
BEGIN
  FOREACH target IN ARRAY ARRAY['statement_layout', 'difference_explanation'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION reject_change()',
      target || '_no_delete', target);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION reject_change()',
      target || '_no_truncate', target);
  END LOOP;
END;
$$;
