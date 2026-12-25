CREATE SEQUENCE "public"."receipt_number" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD COLUMN "reported_paid_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD COLUMN "hold_reason" text;--> statement-breakpoint
ALTER TABLE "provider_event" ADD COLUMN "attempt_id" uuid;--> statement-breakpoint
ALTER TABLE "provider_event" ADD COLUMN "hold_reason" text;--> statement-breakpoint
ALTER TABLE "provider_event" ADD CONSTRAINT "provider_event_attempt_id_payment_attempt_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."payment_attempt"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "provider_event_attempt_idx" ON "provider_event" USING btree ("attempt_id");--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD CONSTRAINT "payment_attempt_hold" CHECK ("payment_attempt"."hold_reason" in ('not_issued', 'over_balance'));--> statement-breakpoint
ALTER TABLE "payment_attempt" ADD CONSTRAINT "payment_attempt_held" CHECK ("payment_attempt"."hold_reason" is null or "payment_attempt"."status" = 'verified');--> statement-breakpoint
ALTER TABLE "provider_event" ADD CONSTRAINT "provider_event_hold" CHECK ("provider_event"."hold_reason" in ('not_issued', 'over_balance', 'unknown_reference', 'mismatched', 'not_confirmed', 'correction'));--> statement-breakpoint
ALTER TABLE "provider_event" ADD CONSTRAINT "provider_event_held" CHECK (("provider_event"."outcome" = 'held') = ("provider_event"."hold_reason" is not null));--> statement-breakpoint

-- Posting confirmed payments ---------------------------------------------------------------------

DROP TRIGGER payment_attempt_guard ON payment_attempt;--> statement-breakpoint
CREATE TRIGGER payment_attempt_guard BEFORE UPDATE ON payment_attempt FOR EACH ROW EXECUTE FUNCTION guard_row(
  'status', 'settled_at', 'checked_at', 'late', 'checkout_url?', 'reported_minor?', 'reported_currency?',
  'reported_paid_at?', 'hold_reason');--> statement-breakpoint
DROP TRIGGER provider_event_guard ON provider_event;--> statement-breakpoint
CREATE TRIGGER provider_event_guard BEFORE UPDATE ON provider_event FOR EACH ROW EXECUTE FUNCTION guard_row(
  'outcome', 'processed_at', 'hold_reason', 'attempt_id?');--> statement-breakpoint

-- A notice can only be called posted when its payment exists. Posted and ignored are final.
CREATE FUNCTION check_provider_event() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.outcome NOT IN ('received', 'ignored') OR NEW.attempt_id IS NOT NULL THEN
      PERFORM refuse('a payment notice starts without a result');
    END IF;
  ELSIF NEW.outcome <> OLD.outcome AND (OLD.outcome IN ('posted', 'ignored') OR NEW.outcome = 'received') THEN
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
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER provider_event_check BEFORE INSERT OR UPDATE ON provider_event
  FOR EACH ROW EXECUTE FUNCTION check_provider_event();
