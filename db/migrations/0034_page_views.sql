CREATE TABLE "page_view" (
	"day" date NOT NULL,
	"page" text NOT NULL,
	"device" text NOT NULL,
	"source" text NOT NULL,
	"views" integer NOT NULL,
	CONSTRAINT "page_view_day_page_device_source_pk" PRIMARY KEY("day","page","device","source"),
	CONSTRAINT "page_view_page" CHECK ("page_view"."page" ~ '^/[a-z0-9/-]{0,199}$'),
	CONSTRAINT "page_view_device" CHECK ("page_view"."device" in ('phone', 'computer')),
	CONSTRAINT "page_view_source" CHECK ("page_view"."source" in ('search', 'social', 'other', 'direct', 'site')),
	CONSTRAINT "page_view_positive" CHECK ("page_view"."views" > 0)
);
--> statement-breakpoint

-- Hand-written, with the shared functions from migration 0003. Only the number may change, and no total is deleted.
CREATE TRIGGER page_view_guard BEFORE UPDATE ON page_view
  FOR EACH ROW EXECUTE FUNCTION guard_row('views');--> statement-breakpoint
CREATE TRIGGER page_view_no_delete BEFORE DELETE ON page_view
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER page_view_no_truncate BEFORE TRUNCATE ON page_view
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
