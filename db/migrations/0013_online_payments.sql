ALTER TABLE "payment_attempt" DROP CONSTRAINT "payment_attempt_status";--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD COLUMN "started_by" text;--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD COLUMN "payer_id" uuid;--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD COLUMN "payer_name" text;--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD COLUMN "beneficiary_name" text;--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD COLUMN "purpose" text;--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD COLUMN "expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD COLUMN "checkout_url" text;--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD COLUMN "checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD COLUMN "reported_minor" bigint;--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD COLUMN "reported_currency" text;--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD COLUMN "late" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD CONSTRAINT "payment_attempt_started_by_user_id_fk" FOREIGN KEY ("started_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD CONSTRAINT "payment_attempt_payer_id_payer_id_fk" FOREIGN KEY ("payer_id") REFERENCES "public"."payer"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payment_attempt_one_open" ON "payment_attempt" USING btree ("invoice_id") WHERE "payment_attempt"."status" in ('started', 'pending');--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD CONSTRAINT "payment_attempt_status" CHECK ("payment_attempt"."status" in ('started', 'pending', 'verified', 'failed', 'mismatched', 'expired'));--> statement-breakpoint

-- Online payment attempts ------------------------------------------------------------------------

-- What an attempt is for is fixed when it starts. Afterwards only the answers of the provider are added.
DROP TRIGGER payment_attempt_guard ON payment_attempt;--> statement-breakpoint
CREATE TRIGGER payment_attempt_guard BEFORE UPDATE ON payment_attempt FOR EACH ROW EXECUTE FUNCTION guard_row(
  'status', 'settled_at', 'checked_at', 'late', 'checkout_url?', 'reported_minor?', 'reported_currency?');--> statement-breakpoint

-- Runs before the guard above, because triggers run in the order of their names.
CREATE FUNCTION check_payment_attempt() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  bill invoice;
  agrees boolean := (NEW.reported_minor, NEW.reported_currency) IS NOT DISTINCT FROM (NEW.amount_minor, NEW.currency);
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'started' OR NEW.late OR NEW.settled_at IS NOT NULL OR NEW.checkout_url IS NOT NULL
      OR NEW.reported_minor IS NOT NULL OR NEW.reported_currency IS NOT NULL THEN
      PERFORM refuse('a payment attempt starts without an answer');
    END IF;
    IF NEW.started_by IS NULL OR NEW.payer_name IS NULL OR NEW.beneficiary_name IS NULL OR NEW.purpose IS NULL
      OR NEW.expires_at IS NULL THEN
      PERFORM refuse('a payment attempt needs a person, a payer, a beneficiary, a purpose and an end');
    END IF;
    SELECT * INTO bill FROM invoice WHERE id = NEW.invoice_id FOR UPDATE;
    IF bill.status IS DISTINCT FROM 'issued' OR NEW.amount_minor > bill.total_minor THEN
      PERFORM refuse('a payment attempt needs an issued invoice of at least its amount');
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status = NEW.status THEN
    IF NEW.settled_at IS DISTINCT FROM OLD.settled_at OR NEW.late IS DISTINCT FROM OLD.late THEN
      PERFORM refuse('the answer of a payment attempt cannot be changed');
    END IF;
    RETURN NEW;
  END IF;
  -- A provider can still confirm what the portal had given up on. A confirmed or held attempt is final.
  IF OLD.status IN ('verified', 'mismatched') OR NEW.status = 'started'
    OR (OLD.status IN ('failed', 'expired') AND NEW.status NOT IN ('verified', 'mismatched')) THEN
    PERFORM refuse('a payment attempt cannot go from ' || OLD.status || ' to ' || NEW.status);
  END IF;
  IF (NEW.settled_at IS NULL) <> (NEW.status = 'pending') THEN
    PERFORM refuse('a settled payment attempt needs a time');
  END IF;
  IF (NEW.status = 'verified' AND NOT agrees)
    OR (NEW.status = 'mismatched' AND (agrees OR NEW.reported_minor IS NULL OR NEW.reported_currency IS NULL)) THEN
    PERFORM refuse('the answer does not fit what the provider reported');
  END IF;
  NEW.late := OLD.status IN ('failed', 'expired');
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER payment_attempt_check BEFORE INSERT OR UPDATE ON payment_attempt
  FOR EACH ROW EXECUTE FUNCTION check_payment_attempt();--> statement-breakpoint

-- Migration 0011 refuses to void an invoice while an attempt is pending or verified. Someone may also be on the
-- payment page already, or have paid another amount.
CREATE FUNCTION check_void_attempts() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM payment_attempt WHERE invoice_id = NEW.id AND status IN ('started', 'mismatched')) THEN
    PERFORM refuse('an invoice with a payment on its way cannot be voided');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER invoice_void_attempts BEFORE UPDATE ON invoice
  FOR EACH ROW WHEN (NEW.status = 'void' AND OLD.status <> 'void') EXECUTE FUNCTION check_void_attempts();
