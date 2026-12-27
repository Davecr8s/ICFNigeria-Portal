CREATE TABLE "activation_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"full_name" text NOT NULL,
	"claimed_chapter_id" text,
	"claimed_global_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmed_at" timestamp with time zone,
	"outcome" text,
	"reason" text,
	"settled_by" text,
	"settled_at" timestamp with time zone,
	CONSTRAINT "activation_request_outcome" CHECK ("activation_request"."outcome" in ('replaced', 'invited', 'closed')),
	CONSTRAINT "activation_request_settled" CHECK (("activation_request"."outcome" is null) = ("activation_request"."settled_at" is null)),
	CONSTRAINT "activation_request_answered" CHECK (coalesce("activation_request"."outcome", 'replaced') = 'replaced' or ("activation_request"."confirmed_at" is not null and "activation_request"."settled_by" is not null)),
	CONSTRAINT "activation_request_reason" CHECK (("activation_request"."outcome" is not distinct from 'closed') = ("activation_request"."reason" is not null)),
	CONSTRAINT "activation_request_self" CHECK ("activation_request"."settled_by" is distinct from "activation_request"."user_id")
);
--> statement-breakpoint
ALTER TABLE "activation_request" ADD CONSTRAINT "activation_request_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activation_request" ADD CONSTRAINT "activation_request_settled_by_user_id_fk" FOREIGN KEY ("settled_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "activation_request_one_open" ON "activation_request" USING btree ("user_id") WHERE "activation_request"."outcome" is null;--> statement-breakpoint

-- Hand-written rules. They use the shared functions from migration 0003.

CREATE FUNCTION check_activation_request() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.confirmed_at IS NOT NULL OR NEW.outcome IS NOT NULL THEN
      PERFORM refuse('a request for an account starts unconfirmed');
    END IF;
  ELSIF NEW.confirmed_at IS DISTINCT FROM OLD.confirmed_at AND OLD.outcome IS NOT NULL THEN
    PERFORM refuse('a request that ended cannot be confirmed');
  ELSIF NEW.outcome = 'replaced' AND OLD.confirmed_at IS NOT NULL THEN
    PERFORM refuse('a confirmed request needs an answer from Membership');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER activation_request_check BEFORE INSERT OR UPDATE ON activation_request
  FOR EACH ROW EXECUTE FUNCTION check_activation_request();--> statement-breakpoint
CREATE TRIGGER activation_request_guard BEFORE UPDATE ON activation_request
  FOR EACH ROW EXECUTE FUNCTION guard_row('confirmed_at?', 'outcome?', 'reason?', 'settled_by?', 'settled_at?');--> statement-breakpoint
CREATE TRIGGER activation_request_no_delete BEFORE DELETE ON activation_request
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER activation_request_no_truncate BEFORE TRUNCATE ON activation_request
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
