CREATE TABLE "access_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"action" text NOT NULL,
	"approval_request_id" uuid NOT NULL,
	"requested_as" text NOT NULL,
	"target_user_id" text,
	"target_name" text NOT NULL,
	"target_email" text NOT NULL,
	"role" text,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"applied_at" timestamp with time zone,
	"role_assignment_id" uuid,
	CONSTRAINT "access_request_approval_request_id_unique" UNIQUE("approval_request_id"),
	CONSTRAINT "access_request_role_assignment_id_unique" UNIQUE("role_assignment_id"),
	CONSTRAINT "access_request_action" CHECK ("access_request"."action" in ('grant_role', 'reset_two_step')),
	CONSTRAINT "access_request_requested_as" CHECK ("access_request"."requested_as" in ('president', 'secretary')),
	CONSTRAINT "access_request_role" CHECK ("access_request"."role" in ('applicant', 'member', 'membership_director', 'membership_support', 'finance_director', 'education_director', 'education_team', 'president', 'vice_president', 'board_member', 'secretary', 'it_admin')),
	CONSTRAINT "access_request_email" CHECK ("access_request"."target_email" = lower(btrim("access_request"."target_email"))),
	CONSTRAINT "access_request_content" CHECK (("access_request"."action" = 'grant_role' and "access_request"."role" is not null) or ("access_request"."action" = 'reset_two_step' and "access_request"."target_user_id" is not null and num_nonnulls("access_request"."role", "access_request"."starts_at", "access_request"."ends_at") = 0)),
	CONSTRAINT "access_request_period" CHECK ("access_request"."ends_at" > "access_request"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "delegation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"from_user_id" text NOT NULL,
	"to_user_id" text NOT NULL,
	"permission" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"reason" text NOT NULL,
	"approved_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by" text,
	CONSTRAINT "delegation_two_people" CHECK ("delegation"."from_user_id" <> "delegation"."to_user_id"),
	CONSTRAINT "delegation_approver" CHECK ("delegation"."approved_by" <> "delegation"."to_user_id"),
	CONSTRAINT "delegation_period" CHECK ("delegation"."ends_at" > "delegation"."starts_at"),
	CONSTRAINT "delegation_revoked" CHECK (("delegation"."revoked_at" is null) = ("delegation"."revoked_by" is null))
);
--> statement-breakpoint
ALTER TABLE "approval_request" DROP CONSTRAINT "approval_request_kind";--> statement-breakpoint
ALTER TABLE "role_assignment" ADD COLUMN "removal_reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "role_assignment" ADD COLUMN "removal_reviewed_by" text;--> statement-breakpoint
ALTER TABLE "session" ADD COLUMN "mfa_verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "session" ADD COLUMN "reauthenticated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "access_request" ADD CONSTRAINT "access_request_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_request" ADD CONSTRAINT "access_request_target_user_id_user_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_request" ADD CONSTRAINT "access_request_role_assignment_id_role_assignment_id_fk" FOREIGN KEY ("role_assignment_id") REFERENCES "public"."role_assignment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delegation" ADD CONSTRAINT "delegation_from_user_id_user_id_fk" FOREIGN KEY ("from_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delegation" ADD CONSTRAINT "delegation_to_user_id_user_id_fk" FOREIGN KEY ("to_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delegation" ADD CONSTRAINT "delegation_approved_by_user_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delegation" ADD CONSTRAINT "delegation_revoked_by_user_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "access_request_open_idx" ON "access_request" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "delegation_to_idx" ON "delegation" USING btree ("to_user_id");--> statement-breakpoint
ALTER TABLE "role_assignment" ADD CONSTRAINT "role_assignment_removal_reviewed_by_user_id_fk" FOREIGN KEY ("removal_reviewed_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_assignment" ADD CONSTRAINT "role_assignment_removal_review" CHECK (num_nonnulls("role_assignment"."removal_reviewed_at", "role_assignment"."removal_reviewed_by") in (0, 2) and ("role_assignment"."removal_reviewed_by" is null or ("role_assignment"."revoked_at" is not null and "role_assignment"."removal_reviewed_by" not in ("role_assignment"."user_id", "role_assignment"."revoked_by"))));--> statement-breakpoint
ALTER TABLE "approval_request" ADD CONSTRAINT "approval_request_kind" CHECK ("approval_request"."kind" in ('fee_schedule', 'payment_match', 'adjustment', 'event_publication', 'certificate_release', 'minutes', 'access_change'));--> statement-breakpoint
-- Hand-written rules. They use the shared functions from migration 0003.

-- Role history can be ended and reviewed, never rewritten or deleted.
CREATE TRIGGER role_assignment_guard BEFORE UPDATE ON "role_assignment"
  FOR EACH ROW EXECUTE FUNCTION guard_row(
    'revoked_at?', 'revoked_by?', 'revoke_reason?', 'removal_reviewed_at?', 'removal_reviewed_by?'
  );--> statement-breakpoint
CREATE TRIGGER role_assignment_no_delete BEFORE DELETE ON "role_assignment"
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER role_assignment_no_truncate BEFORE TRUNCATE ON "role_assignment"
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint

CREATE FUNCTION check_access_request() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.applied_at IS NOT NULL OR NEW.role_assignment_id IS NOT NULL THEN
      PERFORM refuse('an access request is applied only after approval');
    END IF;
    PERFORM require_open_request(NEW.approval_request_id, 'access_change');
    IF EXISTS (
      SELECT 1 FROM approval_request r JOIN "user" u ON u.id = r.requested_by
      WHERE r.id = NEW.approval_request_id AND (u.id = NEW.target_user_id OR lower(u.email) = NEW.target_email)
    ) THEN
      PERFORM refuse('a person cannot request their own access');
    END IF;
  ELSIF NEW.applied_at IS NOT NULL AND OLD.applied_at IS NULL THEN
    PERFORM require_approval(NEW.approval_request_id, 'access_change');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER access_request_check BEFORE INSERT OR UPDATE ON "access_request"
  FOR EACH ROW EXECUTE FUNCTION check_access_request();--> statement-breakpoint
CREATE TRIGGER access_request_guard BEFORE UPDATE ON "access_request"
  FOR EACH ROW EXECUTE FUNCTION guard_row('target_user_id?', 'applied_at?', 'role_assignment_id?');--> statement-breakpoint
CREATE TRIGGER access_request_no_delete BEFORE DELETE ON "access_request"
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER access_request_no_truncate BEFORE TRUNCATE ON "access_request"
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint

CREATE FUNCTION check_access_decision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM access_request a, "user" u
    WHERE a.approval_request_id = NEW.request_id AND u.id = NEW.decided_by
      AND (u.id = a.target_user_id OR lower(u.email) = a.target_email)
  ) THEN
    PERFORM refuse('a person cannot decide their own access');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER approval_decision_access BEFORE INSERT ON "approval_decision"
  FOR EACH ROW EXECUTE FUNCTION check_access_decision();--> statement-breakpoint

CREATE TRIGGER delegation_guard BEFORE UPDATE ON "delegation"
  FOR EACH ROW EXECUTE FUNCTION guard_row('revoked_at?', 'revoked_by?');--> statement-breakpoint
CREATE TRIGGER delegation_no_delete BEFORE DELETE ON "delegation"
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER delegation_no_truncate BEFORE TRUNCATE ON "delegation"
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
