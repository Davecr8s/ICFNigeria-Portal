CREATE TABLE "earlier_payment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"row_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"source_reference" text NOT NULL,
	"paid_on" date NOT NULL,
	"receipt_number" text,
	"payer_name" text,
	"purpose" text,
	CONSTRAINT "earlier_payment_row_id_unique" UNIQUE("row_id"),
	CONSTRAINT "earlier_payment_source_reference_unique" UNIQUE("source_reference"),
	CONSTRAINT "earlier_payment_currency" CHECK ("earlier_payment"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "earlier_payment_amount" CHECK ("earlier_payment"."amount_minor" > 0)
);
--> statement-breakpoint
CREATE TABLE "import_control" (
	"check_id" uuid NOT NULL,
	"currency" text NOT NULL,
	"rows" integer NOT NULL,
	"amount_minor" bigint NOT NULL,
	CONSTRAINT "import_control_check_id_currency_pk" PRIMARY KEY("check_id","currency"),
	CONSTRAINT "import_control_currency" CHECK ("import_control"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "import_control_rows" CHECK ("import_control"."rows" >= 0)
);
--> statement-breakpoint
CREATE TABLE "import_explanation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"check_id" uuid NOT NULL,
	"difference" text NOT NULL,
	"reason" text NOT NULL,
	"explained_by" text NOT NULL,
	"explained_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "import_explanation_difference" CHECK ("import_explanation"."difference" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "import_report" (
	"check_id" uuid PRIMARY KEY NOT NULL,
	"heading_row" integer NOT NULL,
	"rows" integer NOT NULL,
	"empty_rows" integer NOT NULL,
	"result_sha256" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "import_report_sha256" CHECK ("import_report"."result_sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "import_report_rows" CHECK ("import_report"."rows" >= 0 and "import_report"."empty_rows" >= 0 and "import_report"."heading_row" > 0)
);
--> statement-breakpoint
CREATE TABLE "import_total" (
	"check_id" uuid NOT NULL,
	"stage" text NOT NULL,
	"period" text NOT NULL,
	"currency" text NOT NULL,
	"rows" integer NOT NULL,
	"amount_minor" bigint NOT NULL,
	CONSTRAINT "import_total_check_id_stage_period_currency_pk" PRIMARY KEY("check_id","stage","period","currency"),
	CONSTRAINT "import_total_stage" CHECK ("import_total"."stage" in ('file', 'before', 'added', 'after')),
	CONSTRAINT "import_total_currency" CHECK ("import_total"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "import_total_period" CHECK ("import_total"."period" ~ '^([0-9]{4}|unknown)$')
);
--> statement-breakpoint
CREATE TABLE "opening_balance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"row_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"as_at" date NOT NULL,
	CONSTRAINT "opening_balance_row_id_unique" UNIQUE("row_id"),
	CONSTRAINT "opening_balance_once" UNIQUE("member_id","currency","as_at"),
	CONSTRAINT "opening_balance_currency" CHECK ("opening_balance"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
ALTER TABLE "stored_file" DROP CONSTRAINT "stored_file_kind";--> statement-breakpoint
ALTER TABLE "import_batch" DROP CONSTRAINT "import_batch_source";--> statement-breakpoint
ALTER TABLE "import_row_outcome" DROP CONSTRAINT "import_row_outcome_value";--> statement-breakpoint
ALTER TABLE "import_check" ADD COLUMN "positive_means" text;--> statement-breakpoint
ALTER TABLE "import_check" ADD COLUMN "currency" text;--> statement-breakpoint
ALTER TABLE "earlier_payment" ADD CONSTRAINT "earlier_payment_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "earlier_payment" ADD CONSTRAINT "earlier_payment_row_id_import_row_id_fk" FOREIGN KEY ("row_id") REFERENCES "public"."import_row"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_control" ADD CONSTRAINT "import_control_check_id_import_check_id_fk" FOREIGN KEY ("check_id") REFERENCES "public"."import_check"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_explanation" ADD CONSTRAINT "import_explanation_check_id_import_check_id_fk" FOREIGN KEY ("check_id") REFERENCES "public"."import_check"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_explanation" ADD CONSTRAINT "import_explanation_explained_by_user_id_fk" FOREIGN KEY ("explained_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_report" ADD CONSTRAINT "import_report_check_id_import_check_id_fk" FOREIGN KEY ("check_id") REFERENCES "public"."import_check"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_total" ADD CONSTRAINT "import_total_check_id_import_check_id_fk" FOREIGN KEY ("check_id") REFERENCES "public"."import_check"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opening_balance" ADD CONSTRAINT "opening_balance_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opening_balance" ADD CONSTRAINT "opening_balance_row_id_import_row_id_fk" FOREIGN KEY ("row_id") REFERENCES "public"."import_row"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "earlier_payment_member_idx" ON "earlier_payment" USING btree ("member_id","paid_on");--> statement-breakpoint
CREATE INDEX "import_explanation_check_idx" ON "import_explanation" USING btree ("check_id","explained_at");--> statement-breakpoint
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_kind" CHECK ("stored_file"."kind" in ('credential', 'headshot', 'minutes', 'finance_evidence', 'receipt', 'certificate', 'import_source', 'history_source', 'bank_statement', 'payout_report'));--> statement-breakpoint
ALTER TABLE "import_batch" ADD CONSTRAINT "import_batch_source" CHECK ("import_batch"."source" in ('master_list', 'global_report', 'historic_form', 'payment_history', 'opening_balance', 'interim_renewals', 'interim_payments', 'interim_unmatched'));--> statement-breakpoint
ALTER TABLE "import_check" ADD CONSTRAINT "import_check_positive_means" CHECK ("import_check"."positive_means" in ('owes', 'credit'));--> statement-breakpoint
ALTER TABLE "import_check" ADD CONSTRAINT "import_check_currency" CHECK ("import_check"."currency" ~ '^[A-Z]{3}$');--> statement-breakpoint
ALTER TABLE "import_row_outcome" ADD CONSTRAINT "import_row_outcome_value" CHECK ("import_row_outcome"."outcome" in ('member_created', 'chapter_id_added', 'global_id_linked', 'status_recorded', 'details_added', 'payment_recorded', 'balance_recorded', 'no_change', 'left_out'));--> statement-breakpoint

-- Hand-written from here. History that is never changed, as in 0003.
DO $$
DECLARE
  target text;
BEGIN
  FOREACH target IN ARRAY ARRAY[
    'import_report', 'import_control', 'import_total', 'import_explanation', 'earlier_payment', 'opening_balance'
  ] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION reject_change()',
      target || '_no_change', target);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION reject_change()',
      target || '_no_truncate', target);
  END LOOP;
END;
$$;--> statement-breakpoint

-- Files with payments in them are a kind of their own, because other people may open them.
CREATE OR REPLACE FUNCTION check_import_batch() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'uploaded' THEN
      PERFORM refuse('a new import starts as uploaded');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM stored_file WHERE id = NEW.file_id
      AND kind = CASE WHEN NEW.source IN ('master_list', 'global_report', 'historic_form')
        THEN 'import_source' ELSE 'history_source' END
      AND sha256 = NEW.file_sha256 AND uploaded_by = NEW.uploaded_by) THEN
      PERFORM refuse('an import needs its own uploaded file');
    END IF;
  ELSIF NEW.status <> OLD.status THEN
    IF (OLD.status, NEW.status) NOT IN (
      ('uploaded', 'checking'), ('uploaded', 'cancelled'), ('checking', 'review'), ('checking', 'failed'),
      ('failed', 'checking'), ('failed', 'cancelled'), ('review', 'checking'), ('review', 'cancelled'),
      ('review', 'committed')) THEN
      PERFORM refuse('an import cannot take this step');
    END IF;
    IF NEW.status = 'committed' AND NOT EXISTS (SELECT 1 FROM import_commit WHERE import_id = NEW.id) THEN
      PERFORM refuse('an import needs an approval before it is committed');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

-- The January register is only compared. A later migration opens this together with its posting (P24).
CREATE FUNCTION refuse_interim_commit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM import_batch WHERE id = NEW.import_id AND source LIKE 'interim\_%') THEN
    PERFORM refuse('the January register is checked and not committed');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER import_commit_not_interim BEFORE INSERT ON import_commit
  FOR EACH ROW EXECUTE FUNCTION refuse_interim_commit();--> statement-breakpoint

CREATE FUNCTION check_import_explanation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM import_check c JOIN import_batch b ON b.id = c.import_id
    WHERE c.id = NEW.check_id AND b.status = 'review'
      AND c.number = (SELECT max(n.number) FROM import_check n WHERE n.import_id = b.id)) THEN
    PERFORM refuse('a difference is explained only for the newest check of an import in review');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER import_explanation_check BEFORE INSERT ON import_explanation
  FOR EACH ROW EXECUTE FUNCTION check_import_explanation();--> statement-breakpoint

-- A record from before the portal comes only from a row of an approved file, and never from its own approver.
CREATE FUNCTION check_earlier_record() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  approver text;
BEGIN
  SELECT m.approved_by INTO approver FROM import_row r JOIN import_commit m ON m.check_id = r.check_id
    JOIN import_batch b ON b.id = m.import_id
    WHERE r.id = NEW.row_id AND b.status = 'review' AND b.source = TG_ARGV[0];
  IF approver IS NULL THEN
    PERFORM refuse('an earlier record needs a row of an approved file');
  END IF;
  IF EXISTS (SELECT 1 FROM member WHERE id = NEW.member_id AND user_id = approver) THEN
    PERFORM refuse('a person cannot approve their own earlier records');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER earlier_payment_check BEFORE INSERT ON earlier_payment
  FOR EACH ROW EXECUTE FUNCTION check_earlier_record('payment_history');--> statement-breakpoint
CREATE TRIGGER opening_balance_check BEFORE INSERT ON opening_balance
  FOR EACH ROW EXECUTE FUNCTION check_earlier_record('opening_balance');
