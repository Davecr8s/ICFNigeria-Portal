CREATE TABLE "privacy_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"details" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" text DEFAULT 'received' NOT NULL,
	"assigned_to" text,
	"answer" text,
	"settled_by" text,
	"settled_at" timestamp with time zone,
	CONSTRAINT "privacy_request_kind" CHECK ("privacy_request"."kind" in ('correction', 'copy', 'deletion', 'limit')),
	CONSTRAINT "privacy_request_status" CHECK ("privacy_request"."status" in ('received', 'assigned', 'done', 'declined', 'withdrawn')),
	CONSTRAINT "privacy_request_not_own" CHECK ("privacy_request"."assigned_to" is distinct from "privacy_request"."user_id" and ("privacy_request"."settled_by" is distinct from "privacy_request"."user_id" or "privacy_request"."status" = 'withdrawn')),
	CONSTRAINT "privacy_request_assigned" CHECK ("privacy_request"."status" not in ('assigned', 'done', 'declined') or "privacy_request"."assigned_to" is not null),
	CONSTRAINT "privacy_request_settled" CHECK (("privacy_request"."status" in ('done', 'declined', 'withdrawn')) = ("privacy_request"."settled_at" is not null) and ("privacy_request"."settled_at" is null) = ("privacy_request"."settled_by" is null) and ("privacy_request"."status" in ('done', 'declined')) = ("privacy_request"."answer" is not null))
);
--> statement-breakpoint
CREATE TABLE "privacy_request_step" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"status" text NOT NULL,
	"assigned_to" text,
	"note" text,
	"actor_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "privacy_request_step_status" CHECK ("privacy_request_step"."status" in ('received', 'assigned', 'done', 'declined', 'withdrawn'))
);
--> statement-breakpoint
ALTER TABLE "member_request" DROP CONSTRAINT "member_request_kind";--> statement-breakpoint
ALTER TABLE "member_profile" ADD COLUMN "region" text;--> statement-breakpoint
ALTER TABLE "privacy_request" ADD CONSTRAINT "privacy_request_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "privacy_request" ADD CONSTRAINT "privacy_request_assigned_to_user_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "privacy_request" ADD CONSTRAINT "privacy_request_settled_by_user_id_fk" FOREIGN KEY ("settled_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "privacy_request_step" ADD CONSTRAINT "privacy_request_step_request_id_privacy_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."privacy_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "privacy_request_step" ADD CONSTRAINT "privacy_request_step_assigned_to_user_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "privacy_request_step" ADD CONSTRAINT "privacy_request_step_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "privacy_request_one_open" ON "privacy_request" USING btree ("user_id","kind") WHERE "privacy_request"."settled_at" is null;--> statement-breakpoint
CREATE INDEX "privacy_request_open_idx" ON "privacy_request" USING btree ("settled_at","created_at");--> statement-breakpoint
CREATE INDEX "privacy_request_step_request_idx" ON "privacy_request_step" USING btree ("request_id","created_at");--> statement-breakpoint
ALTER TABLE "member_request" ADD CONSTRAINT "member_request_kind" CHECK ("member_request"."kind" in ('global_id', 'global_id_end', 'credential', 'merge', 'link_account', 'recover_email', 'chapter_status', 'full_name'));--> statement-breakpoint

-- Hand-written rules. They use the shared functions from migration 0003.

CREATE TRIGGER privacy_request_step_no_change BEFORE UPDATE OR DELETE ON privacy_request_step
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER privacy_request_step_no_truncate BEFORE TRUNCATE ON privacy_request_step
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER privacy_request_guard BEFORE UPDATE ON privacy_request
  FOR EACH ROW EXECUTE FUNCTION guard_row('status', 'assigned_to', 'answer?', 'settled_by?', 'settled_at?');--> statement-breakpoint
CREATE TRIGGER privacy_request_no_delete BEFORE DELETE ON privacy_request
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER privacy_request_no_truncate BEFORE TRUNCATE ON privacy_request
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint

-- Starts as received, is settled once, and only the person who asked may withdraw it.
CREATE FUNCTION check_privacy_request() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'received' OR NEW.assigned_to IS NOT NULL THEN
      PERFORM refuse('a privacy request starts as received');
    END IF;
    RETURN NEW;
  END IF;
  IF OLD.settled_at IS NOT NULL THEN
    PERFORM refuse('this privacy request is settled');
  END IF;
  IF NEW.status = 'received' OR (NEW.status IN ('done', 'declined') AND OLD.status <> 'assigned') THEN
    PERFORM refuse('a privacy request is assigned before it is answered');
  END IF;
  IF NEW.status = 'withdrawn' AND NEW.settled_by IS DISTINCT FROM NEW.user_id THEN
    PERFORM refuse('only the person who asked may withdraw a privacy request');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER privacy_request_check BEFORE INSERT OR UPDATE ON privacy_request
  FOR EACH ROW EXECUTE FUNCTION check_privacy_request();
