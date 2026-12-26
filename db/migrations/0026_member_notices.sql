CREATE TABLE "member_notice" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"audience" text[] NOT NULL,
	"send_on" date,
	"remind_on" date,
	"drafted_by" text NOT NULL,
	"editors" text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"approval_request_id" uuid,
	"expected_count" integer,
	"stopped_count" integer,
	"settled_at" timestamp with time zone,
	"sent_count" integer,
	"left_out_count" integer,
	"reminded_at" timestamp with time zone,
	"reminder_count" integer,
	"cancelled_by" text,
	"cancel_reason" text,
	CONSTRAINT "member_notice_approval_request_id_unique" UNIQUE("approval_request_id"),
	CONSTRAINT "member_notice_status" CHECK ("member_notice"."status" in ('draft', 'waiting', 'scheduled', 'sent', 'rehearsed', 'cancelled')),
	CONSTRAINT "member_notice_audience" CHECK (cardinality("member_notice"."audience") between 1 and 3 and "member_notice"."audience" <@ array['active', 'lapsed', 'pending']),
	CONSTRAINT "member_notice_words" CHECK (length(btrim("member_notice"."title")) between 3 and 120 and length(btrim("member_notice"."body")) between 10 and 4000),
	CONSTRAINT "member_notice_editors" CHECK ("member_notice"."drafted_by" = any ("member_notice"."editors")),
	CONSTRAINT "member_notice_reminder" CHECK ("member_notice"."send_on" is null or "member_notice"."remind_on" > "member_notice"."send_on"),
	CONSTRAINT "member_notice_approval" CHECK ("member_notice"."status" in ('draft', 'cancelled') or ("member_notice"."approval_request_id" is not null and "member_notice"."expected_count" is not null)),
	CONSTRAINT "member_notice_settled" CHECK (("member_notice"."status" in ('sent', 'rehearsed', 'cancelled')) = ("member_notice"."settled_at" is not null) and ("member_notice"."status" in ('sent', 'rehearsed')) = ("member_notice"."sent_count" is not null) and ("member_notice"."sent_count" is null) = ("member_notice"."left_out_count" is null)),
	CONSTRAINT "member_notice_cancelled" CHECK (("member_notice"."status" = 'cancelled') = ("member_notice"."cancelled_by" is not null) and ("member_notice"."cancelled_by" is null) = ("member_notice"."cancel_reason" is null)),
	CONSTRAINT "member_notice_reminded" CHECK (("member_notice"."reminded_at" is null) = ("member_notice"."reminder_count" is null) and ("member_notice"."reminded_at" is null or ("member_notice"."status" = 'sent' and "member_notice"."remind_on" is not null)))
);
--> statement-breakpoint
CREATE TABLE "member_resource" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"url" text,
	"file_id" uuid,
	"added_by" text NOT NULL,
	"added_as" text NOT NULL,
	"approval_request_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	"removed_at" timestamp with time zone,
	"removed_by" text,
	"remove_reason" text,
	CONSTRAINT "member_resource_file_id_unique" UNIQUE("file_id"),
	CONSTRAINT "member_resource_approval_request_id_unique" UNIQUE("approval_request_id"),
	CONSTRAINT "member_resource_added_as" CHECK ("member_resource"."added_as" in ('membership_director', 'membership_support')),
	CONSTRAINT "member_resource_one_source" CHECK (num_nonnulls("member_resource"."url", "member_resource"."file_id") = 1),
	CONSTRAINT "member_resource_https" CHECK ("member_resource"."url" ~ '^https://[^/@[:space:]]+(/|$)'),
	CONSTRAINT "member_resource_words" CHECK (length(btrim("member_resource"."title")) between 3 and 120 and length(btrim("member_resource"."description")) between 5 and 500),
	CONSTRAINT "member_resource_removed" CHECK (num_nonnulls("member_resource"."removed_at", "member_resource"."removed_by", "member_resource"."remove_reason") in (0, 3) and ("member_resource"."removed_at" is null or "member_resource"."published_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "approval_request" DROP CONSTRAINT "approval_request_kind";--> statement-breakpoint
ALTER TABLE "stored_file" DROP CONSTRAINT "stored_file_kind";--> statement-breakpoint
ALTER TABLE "member_notice" ADD CONSTRAINT "member_notice_drafted_by_user_id_fk" FOREIGN KEY ("drafted_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_notice" ADD CONSTRAINT "member_notice_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_notice" ADD CONSTRAINT "member_notice_cancelled_by_user_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_resource" ADD CONSTRAINT "member_resource_file_id_stored_file_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_resource" ADD CONSTRAINT "member_resource_added_by_user_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_resource" ADD CONSTRAINT "member_resource_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_resource" ADD CONSTRAINT "member_resource_removed_by_user_id_fk" FOREIGN KEY ("removed_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "member_notice_due_idx" ON "member_notice" USING btree ("send_on") WHERE "member_notice"."status" = 'scheduled';--> statement-breakpoint
CREATE INDEX "member_notice_created_idx" ON "member_notice" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "member_resource_open_idx" ON "member_resource" USING btree ("published_at") WHERE "member_resource"."removed_at" is null;--> statement-breakpoint
ALTER TABLE "approval_request" ADD CONSTRAINT "approval_request_kind" CHECK ("approval_request"."kind" in ('fee_schedule', 'payment_match', 'adjustment', 'event_publication', 'certificate_release', 'minutes', 'access_change', 'member_change', 'renewal_cycle', 'instalment_plan', 'finance_exception', 'finance_difference', 'interim_register', 'event_change', 'attendance_rule', 'certificate_template', 'certificate_change', 'role_handover', 'support_access', 'member_notice', 'member_resource'));--> statement-breakpoint
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_kind" CHECK ("stored_file"."kind" in ('credential', 'headshot', 'minutes', 'finance_evidence', 'receipt', 'certificate', 'import_source', 'history_source', 'bank_statement', 'payout_report', 'event_image', 'attendance_report', 'certificate_signature', 'credit_evidence', 'handover_evidence', 'member_resource'));--> statement-breakpoint

-- Hand-written from here (decision 36). They use the shared functions from migration 0003.

-- Words, audience and days change only in a draft. Every other step needs its proof.
CREATE FUNCTION check_member_notice() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  today date := (now() AT TIME ZONE 'Africa/Lagos')::date;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' OR NEW.approval_request_id IS NOT NULL THEN
      PERFORM refuse('a notice starts as a draft');
    END IF;
    RETURN NEW;
  END IF;

  IF (NEW.title, NEW.body, NEW.audience, NEW.send_on, NEW.remind_on, NEW.editors)
    IS DISTINCT FROM (OLD.title, OLD.body, OLD.audience, OLD.send_on, OLD.remind_on, OLD.editors)
    AND NOT (OLD.status = 'draft' AND NEW.status = 'draft') THEN
    PERFORM refuse('the words, audience and days of a notice change only in a draft');
  END IF;
  IF NOT OLD.editors <@ NEW.editors THEN
    PERFORM refuse('nobody who worked on a notice is taken off it');
  END IF;
  IF NEW.approval_request_id IS DISTINCT FROM OLD.approval_request_id
    AND NOT (OLD.status = 'draft' AND NEW.status = 'waiting') THEN
    PERFORM refuse('a notice gets a new approval only when it is sent for one');
  END IF;
  IF NEW.expected_count IS DISTINCT FROM OLD.expected_count AND NOT (OLD.status = 'draft' AND NEW.status = 'waiting') THEN
    PERFORM refuse('the approved number of people cannot be changed');
  END IF;

  IF NEW.status = OLD.status THEN
    IF OLD.status NOT IN ('draft', 'sent') THEN
      PERFORM refuse('nothing about this notice can change now');
    END IF;
    IF OLD.status = 'sent' AND NEW.reminded_at IS NOT NULL AND NEW.remind_on > today THEN
      PERFORM refuse('a reminder does not go out before its day');
    END IF;
    RETURN NEW;
  END IF;

  CASE OLD.status || ' ' || NEW.status
    WHEN 'draft waiting' THEN
      IF NEW.approval_request_id IS NOT DISTINCT FROM OLD.approval_request_id THEN
        PERFORM refuse('each time a notice is sent for approval needs its own request');
      END IF;
      PERFORM require_open_request(NEW.approval_request_id, 'member_notice');
      IF NOT EXISTS (SELECT 1 FROM approval_request WHERE id = NEW.approval_request_id AND requested_by = ANY (NEW.editors)) THEN
        PERFORM refuse('only somebody who worked on a notice sends it for approval');
      END IF;
    WHEN 'waiting scheduled' THEN
      PERFORM require_approval(NEW.approval_request_id, 'member_notice');
    WHEN 'waiting draft' THEN
      IF NOT EXISTS (SELECT 1 FROM approval_request r WHERE r.id = NEW.approval_request_id AND (r.withdrawn_at IS NOT NULL
        OR EXISTS (SELECT 1 FROM approval_decision d WHERE d.request_id = r.id AND d.decision = 'returned'))) THEN
        PERFORM refuse('a notice that waits goes back only when it is returned or withdrawn');
      END IF;
    WHEN 'scheduled draft' THEN
      IF NEW.stopped_count IS NULL OR NEW.stopped_count <= NEW.expected_count THEN
        PERFORM refuse('an approved notice goes back only when it would reach more people');
      END IF;
    WHEN 'scheduled sent', 'scheduled rehearsed' THEN
      PERFORM require_approval(NEW.approval_request_id, 'member_notice');
      IF NEW.send_on > today THEN
        PERFORM refuse('a notice does not go out before its day');
      END IF;
    WHEN 'draft cancelled', 'scheduled cancelled' THEN
      NULL;
    ELSE
      PERFORM refuse('a notice cannot go from ' || OLD.status || ' to ' || NEW.status);
  END CASE;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER member_notice_check BEFORE INSERT OR UPDATE ON member_notice
  FOR EACH ROW EXECUTE FUNCTION check_member_notice();--> statement-breakpoint
CREATE TRIGGER member_notice_guard BEFORE UPDATE ON member_notice
  FOR EACH ROW EXECUTE FUNCTION guard_row(
    'status', 'title', 'body', 'audience', 'send_on', 'remind_on', 'editors', 'updated_at', 'approval_request_id',
    'expected_count', 'stopped_count', 'settled_at?', 'sent_count?', 'left_out_count?', 'reminded_at?', 'reminder_count?',
    'cancelled_by?', 'cancel_reason?'
  );--> statement-breakpoint
CREATE TRIGGER member_notice_no_delete BEFORE DELETE ON member_notice
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER member_notice_no_truncate BEFORE TRUNCATE ON member_notice
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint

-- No code can queue a notice to anyone before it was approved and its day came.
CREATE FUNCTION check_notice_message() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM member_notice n WHERE n.id::text = NEW.target_id AND n.status = 'sent') THEN
    PERFORM refuse('a notice goes to members only after approval');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER notification_member_notice BEFORE INSERT ON notification
  FOR EACH ROW WHEN (NEW.kind IN ('notice.published', 'notice.reminder'))
  EXECUTE FUNCTION check_notice_message();--> statement-breakpoint

CREATE FUNCTION check_member_resource() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.published_at IS NOT NULL OR NEW.removed_at IS NOT NULL THEN
      PERFORM refuse('a resource starts as a request');
    END IF;
    PERFORM require_open_request(NEW.approval_request_id, 'member_resource');
    IF NOT EXISTS (SELECT 1 FROM approval_request WHERE id = NEW.approval_request_id AND requested_by = NEW.added_by) THEN
      PERFORM refuse('a resource is sent for approval by the person who added it');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM role_assignment WHERE user_id = NEW.added_by AND role = NEW.added_as
      AND revoked_at IS NULL AND starts_at <= now() AND (ends_at IS NULL OR ends_at > now())) THEN
      PERFORM refuse('the person does not hold the role they are acting in');
    END IF;
    IF NEW.file_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM stored_file WHERE id = NEW.file_id AND kind = 'member_resource' AND uploaded_by = NEW.added_by
        AND scan_status <> 'rejected' AND removed_at IS NULL) THEN
      PERFORM refuse('the document must be a file that this person added for it');
    END IF;
  ELSIF NEW.published_at IS NOT NULL AND OLD.published_at IS NULL THEN
    PERFORM require_approval(NEW.approval_request_id, 'member_resource');
    IF NEW.file_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM stored_file WHERE id = NEW.file_id AND scan_status = 'clean' AND removed_at IS NULL) THEN
      PERFORM refuse('the document has not been checked');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER member_resource_check BEFORE INSERT OR UPDATE ON member_resource
  FOR EACH ROW EXECUTE FUNCTION check_member_resource();--> statement-breakpoint
CREATE TRIGGER member_resource_guard BEFORE UPDATE ON member_resource
  FOR EACH ROW EXECUTE FUNCTION guard_row('published_at?', 'removed_at?', 'removed_by?', 'remove_reason?');--> statement-breakpoint
CREATE TRIGGER member_resource_no_delete BEFORE DELETE ON member_resource
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER member_resource_no_truncate BEFORE TRUNCATE ON member_resource
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint

-- Who may answer, on top of the general rules of 0003.
CREATE FUNCTION check_member_communication_decision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  notice member_notice;
  resource member_resource;
BEGIN
  SELECT * INTO notice FROM member_notice WHERE approval_request_id = NEW.request_id;
  IF FOUND THEN
    IF NEW.decided_by = ANY (notice.editors) THEN
      PERFORM refuse('nobody decides about a notice they worked on');
    END IF;
    IF NEW.acting_role NOT IN ('president', 'secretary') THEN
      PERFORM refuse('this office does not decide about notices');
    END IF;
  END IF;
  SELECT * INTO resource FROM member_resource WHERE approval_request_id = NEW.request_id;
  IF FOUND AND NOT (NEW.acting_role = 'membership_director'
    OR (resource.added_as = 'membership_director' AND NEW.acting_role IN ('president', 'secretary'))) THEN
    PERFORM refuse('this office does not decide about this resource');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER approval_decision_member_communication BEFORE INSERT ON approval_decision
  FOR EACH ROW EXECUTE FUNCTION check_member_communication_decision();
