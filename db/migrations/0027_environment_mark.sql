CREATE TABLE "environment_mark" (
	"only" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"name" text NOT NULL,
	"marked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "environment_mark_one" CHECK ("environment_mark"."only"),
	CONSTRAINT "environment_mark_name" CHECK ("environment_mark"."name" in ('development', 'test', 'staging', 'production'))
);
--> statement-breakpoint
CREATE TRIGGER environment_mark_no_change BEFORE UPDATE OR DELETE ON "environment_mark"
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER environment_mark_no_truncate BEFORE TRUNCATE ON "environment_mark"
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
