CREATE TABLE "handover_case" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"handover_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"record_id" text NOT NULL,
	"reference" text,
	"outcome" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "handover_case_once" UNIQUE("handover_id","kind","record_id"),
	CONSTRAINT "handover_case_kind" CHECK ("handover_case"."kind" in ('application', 'privacy_request', 'bank_transfer', 'decision')),
	CONSTRAINT "handover_case_outcome" CHECK ("handover_case"."outcome" in ('moved', 'left'))
);
--> statement-breakpoint
CREATE TABLE "role_handover" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"approval_request_id" uuid NOT NULL,
	"requested_as" text NOT NULL,
	"role" text NOT NULL,
	"outgoing_user_id" text,
	"outgoing_assignment_id" uuid,
	"incoming_user_id" text,
	"incoming_name" text NOT NULL,
	"incoming_email" text NOT NULL,
	"effective_at" timestamp with time zone,
	"evidence" text NOT NULL,
	"evidence_file_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"applied_at" timestamp with time zone,
	"role_assignment_id" uuid,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancel_reason" text,
	CONSTRAINT "role_handover_approval_request_id_unique" UNIQUE("approval_request_id"),
	CONSTRAINT "role_handover_evidence_file_id_unique" UNIQUE("evidence_file_id"),
	CONSTRAINT "role_handover_kind" CHECK ("role_handover"."kind" in ('handover', 'recovery')),
	CONSTRAINT "role_handover_requested_as" CHECK ("role_handover"."requested_as" in ('president', 'membership_director', 'secretary')),
	CONSTRAINT "role_handover_role" CHECK ("role_handover"."role" in ('applicant', 'member', 'membership_director', 'membership_support', 'finance_director', 'finance_support', 'education_director', 'education_team', 'president', 'vice_president', 'board_member', 'secretary', 'it_admin')),
	CONSTRAINT "role_handover_not_personal" CHECK ("role_handover"."role" not in ('applicant', 'member')),
	CONSTRAINT "role_handover_email" CHECK ("role_handover"."incoming_email" = lower(btrim("role_handover"."incoming_email"))),
	CONSTRAINT "role_handover_outgoing" CHECK (num_nonnulls("role_handover"."outgoing_user_id", "role_handover"."outgoing_assignment_id") = case "role_handover"."kind" when 'handover' then 2 else 0 end),
	CONSTRAINT "role_handover_two_people" CHECK ("role_handover"."outgoing_user_id" <> "role_handover"."incoming_user_id"),
	CONSTRAINT "role_handover_applied" CHECK (("role_handover"."applied_at" is null) = ("role_handover"."role_assignment_id" is null) and ("role_handover"."applied_at" is null or "role_handover"."incoming_user_id" is not null)),
	CONSTRAINT "role_handover_cancelled" CHECK (num_nonnulls("role_handover"."cancelled_at", "role_handover"."cancelled_by", "role_handover"."cancel_reason") in (0, 3) and num_nonnulls("role_handover"."cancelled_at", "role_handover"."applied_at") <= 1)
);
--> statement-breakpoint
CREATE TABLE "support_access" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"approval_request_id" uuid NOT NULL,
	"requested_by" text NOT NULL,
	"member_id" uuid NOT NULL,
	"minutes" smallint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"ended_by" text,
	CONSTRAINT "support_access_approval_request_id_unique" UNIQUE("approval_request_id"),
	CONSTRAINT "support_access_minutes" CHECK ("support_access"."minutes" between 15 and 120),
	CONSTRAINT "support_access_period" CHECK (("support_access"."starts_at" is null) = ("support_access"."ends_at" is null) and ("support_access"."starts_at" is null or "support_access"."ends_at" = "support_access"."starts_at" + "support_access"."minutes" * interval '1 minute')),
	CONSTRAINT "support_access_ended" CHECK (("support_access"."ended_at" is null) = ("support_access"."ended_by" is null) and ("support_access"."ended_at" is null or "support_access"."starts_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "approval_request" DROP CONSTRAINT "approval_request_kind";--> statement-breakpoint
ALTER TABLE "stored_file" DROP CONSTRAINT "stored_file_kind";--> statement-breakpoint
ALTER TABLE "handover_case" ADD CONSTRAINT "handover_case_handover_id_role_handover_id_fk" FOREIGN KEY ("handover_id") REFERENCES "public"."role_handover"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_handover" ADD CONSTRAINT "role_handover_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_handover" ADD CONSTRAINT "role_handover_outgoing_user_id_user_id_fk" FOREIGN KEY ("outgoing_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_handover" ADD CONSTRAINT "role_handover_outgoing_assignment_id_role_assignment_id_fk" FOREIGN KEY ("outgoing_assignment_id") REFERENCES "public"."role_assignment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_handover" ADD CONSTRAINT "role_handover_incoming_user_id_user_id_fk" FOREIGN KEY ("incoming_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_handover" ADD CONSTRAINT "role_handover_evidence_file_id_stored_file_id_fk" FOREIGN KEY ("evidence_file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_handover" ADD CONSTRAINT "role_handover_role_assignment_id_role_assignment_id_fk" FOREIGN KEY ("role_assignment_id") REFERENCES "public"."role_assignment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_handover" ADD CONSTRAINT "role_handover_cancelled_by_user_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_access" ADD CONSTRAINT "support_access_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_access" ADD CONSTRAINT "support_access_requested_by_user_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_access" ADD CONSTRAINT "support_access_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_access" ADD CONSTRAINT "support_access_ended_by_user_id_fk" FOREIGN KEY ("ended_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "role_handover_open_idx" ON "role_handover" USING btree ("effective_at") WHERE "role_handover"."applied_at" is null and "role_handover"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "support_access_requester_idx" ON "support_access" USING btree ("requested_by","created_at");--> statement-breakpoint
ALTER TABLE "approval_request" ADD CONSTRAINT "approval_request_kind" CHECK ("approval_request"."kind" in ('fee_schedule', 'payment_match', 'adjustment', 'event_publication', 'certificate_release', 'minutes', 'access_change', 'member_change', 'renewal_cycle', 'instalment_plan', 'finance_exception', 'finance_difference', 'interim_register', 'event_change', 'attendance_rule', 'certificate_template', 'certificate_change', 'role_handover', 'support_access'));--> statement-breakpoint
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_kind" CHECK ("stored_file"."kind" in ('credential', 'headshot', 'minutes', 'finance_evidence', 'receipt', 'certificate', 'import_source', 'history_source', 'bank_statement', 'payout_report', 'event_image', 'attendance_report', 'certificate_signature', 'credit_evidence', 'handover_evidence'));--> statement-breakpoint

-- Hand-written from here (decision 35). They use the shared functions from migration 0003.

-- An office that somebody holds now, with two-step verification on, so that they can really use it.
CREATE FUNCTION holds_ready(person text, office text) RETURNS boolean
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM role_assignment a JOIN "user" u ON u.id = a.user_id
    WHERE a.user_id = person AND a.role = office AND a.revoked_at IS NULL
      AND a.starts_at <= now() AND (a.ends_at IS NULL OR a.ends_at > now()) AND u.two_factor_enabled
  )
$$;--> statement-breakpoint

-- Who is the second person: another of the three offices if one is free, and the super admin only if not.
-- For a recovery of the President or the Secretary it is always the super admin. For the last super admin it is never.
CREATE FUNCTION handover_decider(handover uuid) RETURNS text
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT CASE
    WHEN h.kind = 'recovery' AND h.role <> 'it_admin' THEN 'super_admin'
    WHEN h.kind = 'recovery' OR EXISTS (
      SELECT 1 FROM role_assignment a JOIN "user" u ON u.id = a.user_id
      WHERE a.role IN ('president', 'membership_director', 'secretary') AND a.role <> h.requested_as
        AND holds_ready(a.user_id, a.role) AND a.user_id <> r.requested_by
        AND a.user_id IS DISTINCT FROM h.outgoing_user_id AND a.user_id IS DISTINCT FROM h.incoming_user_id
        AND lower(u.email) <> h.incoming_email
    ) THEN 'authoriser'
    ELSE 'super_admin'
  END
  FROM role_handover h JOIN approval_request r ON r.id = h.approval_request_id WHERE h.id = handover
$$;--> statement-breakpoint

-- Somebody who could still agree to access. Asked after the old role ended.
CREATE FUNCTION access_can_be_authorised() RETURNS boolean
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM role_assignment WHERE role IN ('president', 'membership_director', 'secretary')
      AND holds_ready(user_id, role)
  )
$$;--> statement-breakpoint

-- Whether the usual way is blocked, so that a recovery may be asked for.
CREATE FUNCTION recovery_is_needed(office text) RETURNS boolean
LANGUAGE sql STABLE SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT CASE
    WHEN office IN ('president', 'secretary') THEN NOT EXISTS (
      SELECT 1 FROM role_assignment WHERE role IN ('president', 'secretary') AND holds_ready(user_id, role))
    WHEN office = 'it_admin' THEN NOT EXISTS (
      SELECT 1 FROM role_assignment WHERE role = 'it_admin' AND holds_ready(user_id, role))
    ELSE false
  END
$$;--> statement-breakpoint

CREATE FUNCTION check_role_handover() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  asker "user";
  old_role role_assignment;
  new_role role_assignment;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.applied_at IS NOT NULL OR NEW.cancelled_at IS NOT NULL THEN
      PERFORM refuse('a handover starts as a request');
    END IF;
    PERFORM require_open_request(NEW.approval_request_id, 'role_handover');
    SELECT u.* INTO asker FROM approval_request r JOIN "user" u ON u.id = r.requested_by
      WHERE r.id = NEW.approval_request_id;
    IF asker.id = NEW.outgoing_user_id OR asker.id = NEW.incoming_user_id OR lower(asker.email) = NEW.incoming_email THEN
      PERFORM refuse('a person cannot ask for their own handover');
    END IF;
    IF NEW.incoming_user_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM "user" WHERE id = NEW.incoming_user_id AND lower(email) = NEW.incoming_email) THEN
      PERFORM refuse('the role goes to the person who was approved');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM role_assignment WHERE user_id = asker.id AND role = NEW.requested_as
      AND revoked_at IS NULL AND starts_at <= now() AND (ends_at IS NULL OR ends_at > now())) THEN
      PERFORM refuse('the person does not hold the role they are acting in');
    END IF;
    IF NEW.kind = 'handover' THEN
      SELECT * INTO old_role FROM role_assignment WHERE id = NEW.outgoing_assignment_id;
      IF old_role.user_id <> NEW.outgoing_user_id OR old_role.role <> NEW.role OR old_role.revoked_at IS NOT NULL THEN
        PERFORM refuse('a handover names a role that the person holds');
      END IF;
      IF EXISTS (SELECT 1 FROM "user" WHERE id = NEW.outgoing_user_id AND lower(email) = NEW.incoming_email) THEN
        PERFORM refuse('the new person needs an account of their own');
      END IF;
    ELSIF NOT recovery_is_needed(NEW.role) THEN
      PERFORM refuse('a recovery is only for an office that nobody can fill in the usual way');
    END IF;
    IF NEW.kind = 'recovery' AND NEW.role <> 'it_admin' AND NEW.requested_as <> 'membership_director' THEN
      PERFORM refuse('only the Membership Director asks for this recovery');
    END IF;
    IF NEW.evidence_file_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM stored_file WHERE id = NEW.evidence_file_id AND kind = 'handover_evidence'
        AND uploaded_by = asker.id AND scan_status <> 'rejected' AND removed_at IS NULL
    ) THEN
      PERFORM refuse('the proof must be a file that this person added for it');
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.incoming_user_id IS DISTINCT FROM OLD.incoming_user_id THEN
    PERFORM require_approval(NEW.approval_request_id, 'role_handover');
    IF NOT EXISTS (SELECT 1 FROM "user" WHERE id = NEW.incoming_user_id AND lower(email) = NEW.incoming_email) THEN
      PERFORM refuse('the role goes to the person who was approved');
    END IF;
  END IF;
  IF NEW.cancelled_at IS NOT NULL AND OLD.cancelled_at IS NULL THEN
    PERFORM require_approval(NEW.approval_request_id, 'role_handover');
    IF NEW.cancelled_by = NEW.outgoing_user_id OR NEW.cancelled_by = NEW.incoming_user_id THEN
      PERFORM refuse('a person cannot stop their own handover');
    END IF;
  END IF;
  IF NEW.applied_at IS NOT NULL AND OLD.applied_at IS NULL THEN
    PERFORM require_approval(NEW.approval_request_id, 'role_handover');
    IF NEW.effective_at > now() THEN
      PERFORM refuse('a handover does not start before its day');
    END IF;
    IF EXISTS (SELECT 1 FROM role_assignment WHERE id = NEW.outgoing_assignment_id AND revoked_at IS NULL) THEN
      PERFORM refuse('the old role must end in the same step');
    END IF;
    SELECT * INTO new_role FROM role_assignment WHERE id = NEW.role_assignment_id;
    IF new_role.user_id <> NEW.incoming_user_id OR new_role.role <> NEW.role OR new_role.revoked_at IS NOT NULL
      OR new_role.starts_at > now() THEN
      PERFORM refuse('the new role belongs to the person who was approved');
    END IF;
    IF NOT access_can_be_authorised() THEN
      PERFORM refuse('somebody must still be able to authorise access');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER role_handover_check BEFORE INSERT OR UPDATE ON role_handover
  FOR EACH ROW EXECUTE FUNCTION check_role_handover();--> statement-breakpoint
CREATE TRIGGER role_handover_guard BEFORE UPDATE ON role_handover
  FOR EACH ROW EXECUTE FUNCTION guard_row(
    'incoming_user_id?', 'applied_at?', 'role_assignment_id?', 'cancelled_at?', 'cancelled_by?', 'cancel_reason?'
  );--> statement-breakpoint
CREATE TRIGGER role_handover_no_delete BEFORE DELETE ON role_handover
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER role_handover_no_truncate BEFORE TRUNCATE ON role_handover
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint

CREATE FUNCTION check_handover_case() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM role_handover WHERE id = NEW.handover_id AND applied_at IS NOT NULL) THEN
    PERFORM refuse('cases move only when the handover takes effect');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER handover_case_check BEFORE INSERT ON handover_case
  FOR EACH ROW EXECUTE FUNCTION check_handover_case();--> statement-breakpoint
CREATE TRIGGER handover_case_no_change BEFORE UPDATE OR DELETE ON handover_case
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER handover_case_no_truncate BEFORE TRUNCATE ON handover_case
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint

CREATE FUNCTION check_support_access() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.starts_at IS NOT NULL OR NEW.ended_at IS NOT NULL THEN
      PERFORM refuse('support access starts only after approval');
    END IF;
    PERFORM require_open_request(NEW.approval_request_id, 'support_access');
    IF NOT EXISTS (SELECT 1 FROM approval_request WHERE id = NEW.approval_request_id AND requested_by = NEW.requested_by) THEN
      PERFORM refuse('support access is for the person who asked');
    END IF;
    IF EXISTS (SELECT 1 FROM member WHERE id = NEW.member_id AND user_id = NEW.requested_by) THEN
      PERFORM refuse('support access is not for a person''s own record');
    END IF;
  ELSIF NEW.starts_at IS NOT NULL AND OLD.starts_at IS NULL THEN
    PERFORM require_approval(NEW.approval_request_id, 'support_access');
    IF NEW.starts_at NOT BETWEEN now() - interval '5 minutes' AND now() + interval '5 minutes' THEN
      PERFORM refuse('support access starts when it is approved');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER support_access_check BEFORE INSERT OR UPDATE ON support_access
  FOR EACH ROW EXECUTE FUNCTION check_support_access();--> statement-breakpoint
CREATE TRIGGER support_access_guard BEFORE UPDATE ON support_access
  FOR EACH ROW EXECUTE FUNCTION guard_row('starts_at?', 'ends_at?', 'ended_at?', 'ended_by?');--> statement-breakpoint
CREATE TRIGGER support_access_no_delete BEFORE DELETE ON support_access
  FOR EACH ROW EXECUTE FUNCTION reject_change();--> statement-breakpoint
CREATE TRIGGER support_access_no_truncate BEFORE TRUNCATE ON support_access
  FOR EACH STATEMENT EXECUTE FUNCTION reject_change();--> statement-breakpoint

-- Two people of two offices, neither leaving nor coming in, on top of the general rules of 0003.
CREATE FUNCTION check_handover_decision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  target role_handover;
BEGIN
  SELECT * INTO target FROM role_handover WHERE approval_request_id = NEW.request_id;
  IF FOUND THEN
    IF EXISTS (SELECT 1 FROM "user" u WHERE u.id = NEW.decided_by
      AND (u.id = target.outgoing_user_id OR u.id = target.incoming_user_id OR lower(u.email) = target.incoming_email)) THEN
      PERFORM refuse('a person cannot decide their own handover');
    END IF;
    IF NEW.acting_role = target.requested_as OR NEW.acting_role NOT IN ('president', 'membership_director', 'secretary', 'it_admin')
      OR (NEW.acting_role = 'it_admin') <> (handover_decider(target.id) = 'super_admin') THEN
      PERFORM refuse('this office is not the second one for this handover');
    END IF;
    IF NEW.decision = 'approved' AND target.evidence_file_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM stored_file WHERE id = target.evidence_file_id AND scan_status = 'clean' AND removed_at IS NULL
    ) THEN
      PERFORM refuse('the proof has not been checked');
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM support_access WHERE approval_request_id = NEW.request_id) THEN
    IF NEW.acting_role NOT IN ('president', 'membership_director', 'secretary') THEN
      PERFORM refuse('this office does not decide about support access');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER approval_decision_handover BEFORE INSERT ON approval_decision
  FOR EACH ROW EXECUTE FUNCTION check_handover_decision();
