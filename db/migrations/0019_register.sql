CREATE TABLE "interim_payment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"row_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"renewal_id" uuid NOT NULL,
	"source_reference" text NOT NULL,
	"bank_reference" text,
	"paid_on" date NOT NULL,
	"payer_name" text,
	"receipt_number" text,
	CONSTRAINT "interim_payment_row_id_unique" UNIQUE("row_id"),
	CONSTRAINT "interim_payment_source_reference_unique" UNIQUE("source_reference"),
	CONSTRAINT "interim_payment_currency" CHECK ("interim_payment"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "interim_payment_amount" CHECK ("interim_payment"."amount_minor" > 0)
);
--> statement-breakpoint
CREATE TABLE "interim_renewal" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"row_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"member_id" uuid NOT NULL,
	"renewal_year" integer NOT NULL,
	"renewal_reference" text NOT NULL,
	"tier" text,
	"purpose" text,
	"confirmed_on" date NOT NULL,
	CONSTRAINT "interim_renewal_row_id_unique" UNIQUE("row_id"),
	CONSTRAINT "interim_renewal_renewal_reference_unique" UNIQUE("renewal_reference"),
	CONSTRAINT "interim_renewal_once" UNIQUE("member_id","renewal_year"),
	CONSTRAINT "interim_renewal_currency" CHECK ("interim_renewal"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "interim_renewal_amount" CHECK ("interim_renewal"."amount_minor" > 0)
);
--> statement-breakpoint
CREATE TABLE "interim_unmatched" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"row_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"source_reference" text NOT NULL,
	"bank_reference" text,
	"paid_on" date NOT NULL,
	"refund_requested" boolean NOT NULL,
	CONSTRAINT "interim_unmatched_row_id_unique" UNIQUE("row_id"),
	CONSTRAINT "interim_unmatched_source_reference_unique" UNIQUE("source_reference"),
	CONSTRAINT "interim_unmatched_currency" CHECK ("interim_unmatched"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "interim_unmatched_amount" CHECK ("interim_unmatched"."amount_minor" > 0)
);
--> statement-breakpoint
CREATE TABLE "register_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"approval_request_id" uuid NOT NULL,
	"renewal_year" integer NOT NULL,
	"renewals_check_id" uuid NOT NULL,
	"payments_check_id" uuid NOT NULL,
	"unmatched_check_id" uuid NOT NULL,
	"contents" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "register_request_approval_request_id_unique" UNIQUE("approval_request_id"),
	CONSTRAINT "register_request_contents" CHECK ("register_request"."contents" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "register_request_year" CHECK ("register_request"."renewal_year" between 2000 and 2100)
);
--> statement-breakpoint
ALTER TABLE "approval_request" DROP CONSTRAINT "approval_request_kind";--> statement-breakpoint
ALTER TABLE "approval_request" DROP CONSTRAINT "approval_request_match_needs_two";--> statement-breakpoint
ALTER TABLE "import_row_outcome" DROP CONSTRAINT "import_row_outcome_value";--> statement-breakpoint
ALTER TABLE "interim_payment" ADD CONSTRAINT "interim_payment_row_id_import_row_id_fk" FOREIGN KEY ("row_id") REFERENCES "public"."import_row"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interim_payment" ADD CONSTRAINT "interim_payment_request_id_register_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."register_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interim_payment" ADD CONSTRAINT "interim_payment_renewal_id_interim_renewal_id_fk" FOREIGN KEY ("renewal_id") REFERENCES "public"."interim_renewal"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interim_renewal" ADD CONSTRAINT "interim_renewal_row_id_import_row_id_fk" FOREIGN KEY ("row_id") REFERENCES "public"."import_row"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interim_renewal" ADD CONSTRAINT "interim_renewal_request_id_register_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."register_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interim_renewal" ADD CONSTRAINT "interim_renewal_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interim_unmatched" ADD CONSTRAINT "interim_unmatched_row_id_import_row_id_fk" FOREIGN KEY ("row_id") REFERENCES "public"."import_row"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interim_unmatched" ADD CONSTRAINT "interim_unmatched_request_id_register_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."register_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "register_request" ADD CONSTRAINT "register_request_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "register_request" ADD CONSTRAINT "register_request_renewals_check_id_import_check_id_fk" FOREIGN KEY ("renewals_check_id") REFERENCES "public"."import_check"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "register_request" ADD CONSTRAINT "register_request_payments_check_id_import_check_id_fk" FOREIGN KEY ("payments_check_id") REFERENCES "public"."import_check"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "register_request" ADD CONSTRAINT "register_request_unmatched_check_id_import_check_id_fk" FOREIGN KEY ("unmatched_check_id") REFERENCES "public"."import_check"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "interim_payment_renewal_idx" ON "interim_payment" USING btree ("renewal_id","paid_on");--> statement-breakpoint
CREATE UNIQUE INDEX "interim_payment_receipt" ON "interim_payment" USING btree (upper("receipt_number"));--> statement-breakpoint
CREATE UNIQUE INDEX "interim_payment_bank" ON "interim_payment" USING btree (upper("bank_reference"));--> statement-breakpoint
ALTER TABLE "approval_request" ADD CONSTRAINT "approval_request_kind" CHECK ("approval_request"."kind" in ('fee_schedule', 'payment_match', 'adjustment', 'event_publication', 'certificate_release', 'minutes', 'access_change', 'member_change', 'renewal_cycle', 'instalment_plan', 'finance_exception', 'finance_difference', 'interim_register'));--> statement-breakpoint
ALTER TABLE "approval_request" ADD CONSTRAINT "approval_request_match_needs_two" CHECK ("approval_request"."kind" not in ('payment_match', 'interim_register') or "approval_request"."required_approvals" = 2);--> statement-breakpoint
ALTER TABLE "import_row_outcome" ADD CONSTRAINT "import_row_outcome_value" CHECK ("import_row_outcome"."outcome" in ('member_created', 'chapter_id_added', 'global_id_linked', 'status_recorded', 'details_added', 'payment_recorded', 'balance_recorded', 'renewal_recorded', 'unmatched_listed', 'no_change', 'left_out'));--> statement-breakpoint

-- Hand-written from here. History that is never changed, as in 0003.
DO $$
DECLARE
  target text;
BEGIN
  FOREACH target IN ARRAY ARRAY['register_request', 'interim_renewal', 'interim_payment', 'interim_unmatched'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION reject_change()',
      target || '_no_change', target);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION reject_change()',
      target || '_no_truncate', target);
  END LOOP;
END;
$$;--> statement-breakpoint

-- Whether the January register asked this person, or a record joined to theirs, for the dues of a year.
CREATE FUNCTION in_register(person uuid, dues_year integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM interim_renewal n WHERE n.member_id = person AND n.renewal_year = dues_year)
    OR EXISTS (SELECT 1 FROM member_merge g JOIN interim_renewal n ON n.member_id = g.duplicate_member_id
      WHERE g.member_id = person AND n.renewal_year = dues_year);
$$;--> statement-breakpoint

-- Replaces the version of migration 0012. New: "interim", for people whose dues for that year are in the January
-- register. They get no reminder and no second invoice, and nothing lapses by itself.
CREATE OR REPLACE VIEW "renewal_status" AS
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
    WHEN b.billing_status IS NULL AND in_register(m.id, c.renewal_year) THEN 'interim'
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

-- Asking for the two approvals ---------------------------------------------------------------------

CREATE FUNCTION check_register_request() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM require_open_request(NEW.approval_request_id, 'interim_register');
  IF (SELECT count(*) FROM (VALUES (NEW.renewals_check_id, 'interim_renewals'), (NEW.payments_check_id, 'interim_payments'),
      (NEW.unmatched_check_id, 'interim_unmatched')) wanted (check_id, source)
    JOIN import_check c ON c.id = wanted.check_id
    JOIN import_batch b ON b.id = c.import_id AND b.source = wanted.source AND b.status = 'review'
    WHERE c.number = (SELECT max(n.number) FROM import_check n WHERE n.import_id = b.id)) <> 3 THEN
    PERFORM refuse('a register needs the newest check of each of its three sheets');
  END IF;
  IF (SELECT count(DISTINCT b.file_date) FROM import_check c JOIN import_batch b ON b.id = c.import_id
    WHERE c.id IN (NEW.renewals_check_id, NEW.payments_check_id, NEW.unmatched_check_id)) <> 1 THEN
    PERFORM refuse('the three sheets must describe the same day');
  END IF;
  IF EXISTS (SELECT 1 FROM register_request o JOIN import_commit m ON m.check_id = o.renewals_check_id
    WHERE o.renewal_year = NEW.renewal_year) THEN
    PERFORM refuse('the register of this year was already added');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER register_request_check BEFORE INSERT ON register_request
  FOR EACH ROW EXECUTE FUNCTION check_register_request();--> statement-breakpoint

-- The Finance Director and the Membership Director, neither of whom added a sheet or is in the register.
CREATE FUNCTION check_register_decision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  wanted register_request;
BEGIN
  IF (SELECT kind FROM approval_request WHERE id = NEW.request_id) <> 'interim_register' THEN
    RETURN NEW;
  END IF;
  SELECT * INTO wanted FROM register_request WHERE approval_request_id = NEW.request_id;
  IF wanted.id IS NULL OR NEW.acting_role NOT IN ('finance_director', 'membership_director') THEN
    PERFORM refuse('only the Finance Director and the Membership Director decide on a register');
  END IF;
  IF EXISTS (SELECT 1 FROM import_check c JOIN import_batch b ON b.id = c.import_id
    WHERE c.id IN (wanted.renewals_check_id, wanted.payments_check_id, wanted.unmatched_check_id)
      AND NEW.decided_by IN (b.uploaded_by, c.requested_by)) THEN
    PERFORM refuse('a person cannot decide on a register they prepared');
  END IF;
  IF EXISTS (SELECT 1 FROM import_row r JOIN member m ON m.user_id = NEW.decided_by
    WHERE r.check_id = wanted.renewals_check_id AND (r.member_id = m.id
      OR EXISTS (SELECT 1 FROM import_row_decision d WHERE d.row_id = r.id AND d.member_id = m.id))) THEN
    PERFORM refuse('a person cannot decide on a register that holds their own renewal');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER approval_decision_register BEFORE INSERT ON approval_decision
  FOR EACH ROW EXECUTE FUNCTION check_register_decision();--> statement-breakpoint

-- Adding it, once and as a whole -------------------------------------------------------------------

-- Replaces the rule of migration 0018, which refused every sheet of the register.
CREATE OR REPLACE FUNCTION refuse_interim_commit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  wanted register_request;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM import_batch WHERE id = NEW.import_id AND source LIKE 'interim\_%') THEN
    RETURN NEW;
  END IF;
  SELECT * INTO wanted FROM register_request q
    WHERE NEW.check_id IN (q.renewals_check_id, q.payments_check_id, q.unmatched_check_id)
      AND request_alive(q.approval_request_id)
    ORDER BY q.created_at DESC LIMIT 1;
  IF wanted.id IS NULL THEN
    PERFORM refuse('the January register is added only as a whole, after two approvals');
  END IF;
  PERFORM require_approval(wanted.approval_request_id, 'interim_register');
  IF NOT EXISTS (SELECT 1 FROM approval_decision
    WHERE request_id = wanted.approval_request_id AND decided_by = NEW.approved_by) THEN
    PERFORM refuse('only a director who approved the register can add it');
  END IF;
  IF EXISTS (SELECT 1 FROM register_request o JOIN import_commit m ON m.check_id = o.renewals_check_id
    WHERE o.renewal_year = wanted.renewal_year AND o.renewals_check_id <> wanted.renewals_check_id) THEN
    PERFORM refuse('the register of this year was already added');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

CREATE FUNCTION check_register_whole() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM register_request q CROSS JOIN LATERAL
      unnest(ARRAY[q.renewals_check_id, q.payments_check_id, q.unmatched_check_id]) one (check_id)
    JOIN import_check c ON c.id = one.check_id JOIN import_batch b ON b.id = c.import_id
    WHERE NEW.check_id IN (q.renewals_check_id, q.payments_check_id, q.unmatched_check_id)
      AND request_alive(q.approval_request_id) AND b.status <> 'committed'
  ) THEN
    PERFORM refuse('the three sheets of the register are added together');
  END IF;
  RETURN NULL;
END;
$$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER import_commit_whole AFTER INSERT ON import_commit DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_register_whole();--> statement-breakpoint

-- A record of the register comes only from a row of its own approved sheet, while that sheet is being added.
CREATE FUNCTION check_interim_record() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  wanted register_request;
  line import_row;
BEGIN
  SELECT * INTO wanted FROM register_request WHERE id = NEW.request_id;
  SELECT * INTO line FROM import_row WHERE id = NEW.row_id;
  IF line.check_id IS DISTINCT FROM (CASE TG_TABLE_NAME WHEN 'interim_renewal' THEN wanted.renewals_check_id
      WHEN 'interim_payment' THEN wanted.payments_check_id ELSE wanted.unmatched_check_id END)
    OR NOT EXISTS (SELECT 1 FROM import_commit m JOIN import_batch b ON b.id = m.import_id
      WHERE m.check_id = line.check_id AND b.status = 'review') THEN
    PERFORM refuse('a record of the register needs a row of its approved sheet');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER interim_renewal_check BEFORE INSERT ON interim_renewal
  FOR EACH ROW EXECUTE FUNCTION check_interim_record();--> statement-breakpoint
CREATE TRIGGER interim_payment_check BEFORE INSERT ON interim_payment
  FOR EACH ROW EXECUTE FUNCTION check_interim_record();--> statement-breakpoint
CREATE TRIGGER interim_unmatched_check BEFORE INSERT ON interim_unmatched
  FOR EACH ROW EXECUTE FUNCTION check_interim_record();--> statement-breakpoint

CREATE FUNCTION check_interim_renewal() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  -- An invoice for the same person waits here until this is done, and the other way round.
  PERFORM 1 FROM member WHERE id = NEW.member_id FOR UPDATE;
  IF NEW.renewal_year IS DISTINCT FROM (SELECT renewal_year FROM register_request WHERE id = NEW.request_id)
    OR NOT EXISTS (SELECT 1 FROM import_row r WHERE r.id = NEW.row_id AND (r.member_id = NEW.member_id
      OR EXISTS (SELECT 1 FROM import_row_decision d WHERE d.row_id = r.id AND d.member_id = NEW.member_id))) THEN
    PERFORM refuse('a renewal of the register keeps its own year and member');
  END IF;
  IF EXISTS (SELECT 1 FROM member_merge WHERE duplicate_member_id = NEW.member_id) THEN
    PERFORM refuse('a joined record takes no new renewal');
  END IF;
  IF EXISTS (SELECT 1 FROM invoice i WHERE i.status = 'issued' AND i.renewal_year = NEW.renewal_year
    AND (i.member_id = NEW.member_id
      OR i.member_id IN (SELECT duplicate_member_id FROM member_merge WHERE member_id = NEW.member_id))) THEN
    PERFORM refuse('this member already has an invoice for that year');
  END IF;
  IF EXISTS (SELECT 1 FROM register_request q JOIN approval_decision d ON d.request_id = q.approval_request_id
    JOIN member m ON m.user_id = d.decided_by WHERE q.id = NEW.request_id AND m.id = NEW.member_id) THEN
    PERFORM refuse('a person cannot approve their own renewal');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER interim_renewal_person BEFORE INSERT ON interim_renewal
  FOR EACH ROW EXECUTE FUNCTION check_interim_renewal();--> statement-breakpoint

-- Nothing is billed or counted twice ---------------------------------------------------------------

CREATE FUNCTION check_register_invoice() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  PERFORM 1 FROM member WHERE id = NEW.member_id FOR UPDATE;
  IF in_register(NEW.member_id, NEW.renewal_year) THEN
    PERFORM refuse('the dues of this year are in the January register');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER invoice_not_in_register BEFORE UPDATE ON invoice
  FOR EACH ROW WHEN (OLD.status <> 'issued' AND NEW.status = 'issued' AND NEW.renewal_year IS NOT NULL)
  EXECUTE FUNCTION check_register_invoice();--> statement-breakpoint

CREATE FUNCTION bank_key(reference text) RETURNS text LANGUAGE sql IMMUTABLE
  SET search_path = pg_catalog, public, pg_temp AS $$ SELECT nullif(upper(btrim(reference)), '') $$;--> statement-breakpoint

-- The payment of the register that this line of a bank statement already paid for, if any.
CREATE FUNCTION bank_entry_register(entry uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT n.source_reference FROM bank_entry b JOIN interim_payment n ON upper(n.bank_reference) = bank_key(b.bank_reference)
    WHERE b.id = entry;
$$;--> statement-breakpoint

CREATE FUNCTION check_register_payment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  bank_ref text;
BEGIN
  SELECT bank_key(bank_reference) INTO bank_ref FROM bank_entry WHERE id = NEW.bank_entry_id;
  IF bank_ref IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(72419019, hashtext(bank_ref));
    IF bank_entry_register(NEW.bank_entry_id) IS NOT NULL THEN
      PERFORM refuse('the January register already counted this transfer');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER payment_not_in_register BEFORE INSERT ON payment
  FOR EACH ROW WHEN (NEW.bank_entry_id IS NOT NULL) EXECUTE FUNCTION check_register_payment();--> statement-breakpoint

CREATE FUNCTION check_interim_payment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  bank_ref text := bank_key(NEW.bank_reference);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM interim_renewal
    WHERE id = NEW.renewal_id AND request_id = NEW.request_id AND currency = NEW.currency) THEN
    PERFORM refuse('a payment of the register needs a renewal of the same register');
  END IF;
  IF bank_ref IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(72419019, hashtext(bank_ref));
    IF EXISTS (SELECT 1 FROM payment p JOIN bank_entry b ON b.id = p.bank_entry_id
      WHERE bank_key(b.bank_reference) = bank_ref) THEN
      PERFORM refuse('the portal already recorded this transfer');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER interim_payment_counted BEFORE INSERT ON interim_payment
  FOR EACH ROW EXECUTE FUNCTION check_interim_payment();
