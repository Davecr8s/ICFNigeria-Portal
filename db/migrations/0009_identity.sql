CREATE TABLE "email_change" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"request_id" uuid,
	"old_email" text NOT NULL,
	"new_email" text NOT NULL,
	"token_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"result" text,
	"settled_at" timestamp with time zone,
	CONSTRAINT "email_change_request_id_unique" UNIQUE("request_id"),
	CONSTRAINT "email_change_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "email_change_result" CHECK ("email_change"."result" in ('used', 'cancelled')),
	CONSTRAINT "email_change_settled" CHECK (("email_change"."result" is null) = ("email_change"."settled_at" is null))
);
--> statement-breakpoint
CREATE TABLE "member_invite" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"request_id" uuid,
	"reason" text NOT NULL,
	"invited_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"answer" text,
	"answered_at" timestamp with time zone,
	CONSTRAINT "member_invite_request_id_unique" UNIQUE("request_id"),
	CONSTRAINT "member_invite_answer" CHECK ("member_invite"."answer" in ('accepted', 'declined', 'cancelled')),
	CONSTRAINT "member_invite_answered" CHECK (("member_invite"."answer" is null) = ("member_invite"."answered_at" is null))
);
--> statement-breakpoint
CREATE TABLE "member_merge" (
	"request_id" uuid PRIMARY KEY NOT NULL,
	"member_id" uuid NOT NULL,
	"duplicate_member_id" uuid NOT NULL,
	"account_moved" boolean NOT NULL,
	"merged_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_merge_duplicate_member_id_unique" UNIQUE("duplicate_member_id")
);
--> statement-breakpoint
CREATE TABLE "member_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"approval_request_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"member_id" uuid NOT NULL,
	"other_member_id" uuid,
	"value" text,
	"old_value" text,
	"valid_until" date,
	"evidence_on" date,
	"basis" text,
	"evidence_file_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"settled_at" timestamp with time zone,
	"applied_at" timestamp with time zone,
	CONSTRAINT "member_request_approval_request_id_unique" UNIQUE("approval_request_id"),
	CONSTRAINT "member_request_kind" CHECK ("member_request"."kind" in ('global_id', 'global_id_end', 'credential', 'merge', 'link_account', 'recover_email', 'chapter_status')),
	CONSTRAINT "member_request_basis" CHECK ("member_request"."basis" in ('document', 'global_id', 'contact', 'name_or_email')),
	CONSTRAINT "member_request_merge" CHECK (("member_request"."kind" = 'merge') = ("member_request"."other_member_id" is not null) and ("member_request"."kind" = 'merge') = ("member_request"."basis" is not null) and "member_request"."other_member_id" is distinct from "member_request"."member_id"),
	CONSTRAINT "member_request_value" CHECK (("member_request"."value" is null) = ("member_request"."kind" in ('merge', 'global_id_end'))),
	CONSTRAINT "member_request_applied" CHECK ("member_request"."applied_at" is null or "member_request"."settled_at" is not null)
);
--> statement-breakpoint
ALTER TABLE "approval_request" DROP CONSTRAINT "approval_request_kind";--> statement-breakpoint
ALTER TABLE "chapter_status_change" ADD COLUMN "request_id" uuid;--> statement-breakpoint
ALTER TABLE "email_change" ADD CONSTRAINT "email_change_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_change" ADD CONSTRAINT "email_change_request_id_member_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."member_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_invite" ADD CONSTRAINT "member_invite_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_invite" ADD CONSTRAINT "member_invite_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_invite" ADD CONSTRAINT "member_invite_request_id_member_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."member_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_invite" ADD CONSTRAINT "member_invite_invited_by_user_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_merge" ADD CONSTRAINT "member_merge_request_id_member_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."member_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_merge" ADD CONSTRAINT "member_merge_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_merge" ADD CONSTRAINT "member_merge_duplicate_member_id_member_id_fk" FOREIGN KEY ("duplicate_member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_request" ADD CONSTRAINT "member_request_approval_request_id_approval_request_id_fk" FOREIGN KEY ("approval_request_id") REFERENCES "public"."approval_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_request" ADD CONSTRAINT "member_request_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_request" ADD CONSTRAINT "member_request_other_member_id_member_id_fk" FOREIGN KEY ("other_member_id") REFERENCES "public"."member"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_request" ADD CONSTRAINT "member_request_evidence_file_id_stored_file_id_fk" FOREIGN KEY ("evidence_file_id") REFERENCES "public"."stored_file"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "email_change_one_open" ON "email_change" USING btree ("user_id") WHERE "email_change"."settled_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "member_invite_one_per_member" ON "member_invite" USING btree ("member_id") WHERE "member_invite"."answer" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "member_invite_one_per_user" ON "member_invite" USING btree ("user_id") WHERE "member_invite"."answer" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "member_request_one_open" ON "member_request" USING btree ("member_id","kind") WHERE "member_request"."settled_at" is null;--> statement-breakpoint
CREATE INDEX "member_request_open_idx" ON "member_request" USING btree ("settled_at","created_at");--> statement-breakpoint
ALTER TABLE "chapter_status_change" ADD CONSTRAINT "chapter_status_change_request_id_member_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."member_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chapter_status_change" ADD CONSTRAINT "chapter_status_change_request_id_unique" UNIQUE("request_id");--> statement-breakpoint
ALTER TABLE "approval_request" ADD CONSTRAINT "approval_request_kind" CHECK ("approval_request"."kind" in ('fee_schedule', 'payment_match', 'adjustment', 'event_publication', 'certificate_release', 'minutes', 'access_change', 'member_change'));--> statement-breakpoint

-- Hand-written rules. They use the shared functions from migration 0003.

DO $$
DECLARE
  target text;
  columns text;
BEGIN
  EXECUTE 'CREATE TRIGGER member_merge_no_change BEFORE UPDATE OR DELETE ON member_merge FOR EACH ROW EXECUTE FUNCTION reject_change()';
  EXECUTE 'CREATE TRIGGER member_merge_no_truncate BEFORE TRUNCATE ON member_merge FOR EACH STATEMENT EXECUTE FUNCTION reject_change()';
  FOR target, columns IN VALUES
    ('member_request', '''settled_at?'', ''applied_at?'''),
    ('member_invite', '''answer?'', ''answered_at?'''),
    ('email_change', '''token_hash'', ''result?'', ''settled_at?''')
  LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION guard_row(%s)',
      target || '_guard', target, columns);
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION reject_change()',
      target || '_no_delete', target);
    EXECUTE format('CREATE TRIGGER %I BEFORE TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION reject_change()',
      target || '_no_truncate', target);
  END LOOP;
END;
$$;--> statement-breakpoint

-- A request is applied only after approval, and approval covers what was asked.
CREATE FUNCTION check_member_request() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.settled_at IS NOT NULL OR NEW.applied_at IS NOT NULL THEN
      PERFORM refuse('a member request is applied only after approval');
    END IF;
    PERFORM require_open_request(NEW.approval_request_id, 'member_change');
  ELSIF NEW.applied_at IS NOT NULL AND OLD.applied_at IS NULL THEN
    PERFORM require_approval(NEW.approval_request_id, 'member_change');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER member_request_check BEFORE INSERT OR UPDATE ON "member_request"
  FOR EACH ROW EXECUTE FUNCTION check_member_request();--> statement-breakpoint

-- DRAFT roles until D15 and D28 are answered: the Membership Director, or the President for Chapter status.
CREATE FUNCTION check_member_decision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  request member_request;
BEGIN
  SELECT * INTO request FROM member_request WHERE approval_request_id = NEW.request_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;
  IF NEW.acting_role <> (CASE request.kind WHEN 'chapter_status' THEN 'president' ELSE 'membership_director' END) THEN
    PERFORM refuse('this role cannot decide this member request');
  END IF;
  IF EXISTS (
    SELECT 1 FROM member WHERE id IN (request.member_id, request.other_member_id) AND user_id = NEW.decided_by
  ) THEN
    PERFORM refuse('a person cannot decide a change to their own record');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER approval_decision_member BEFORE INSERT ON "approval_decision"
  FOR EACH ROW EXECUTE FUNCTION check_member_decision();--> statement-breakpoint

-- Joining two records ----------------------------------------------------------------------------

CREATE FUNCTION check_member_merge() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  request member_request;
  kept member;
  duplicate member;
BEGIN
  -- Always in the same order, so that two merges cannot wait for each other.
  PERFORM 1 FROM member WHERE id IN (NEW.member_id, NEW.duplicate_member_id) ORDER BY id FOR UPDATE;
  SELECT * INTO request FROM member_request WHERE id = NEW.request_id FOR UPDATE;
  SELECT * INTO kept FROM member WHERE id = NEW.member_id;
  SELECT * INTO duplicate FROM member WHERE id = NEW.duplicate_member_id;
  IF request.kind <> 'merge' OR request.settled_at IS NOT NULL OR request.member_id <> NEW.member_id
    OR request.other_member_id <> NEW.duplicate_member_id THEN
    PERFORM refuse('a merge needs its own open request');
  END IF;
  PERFORM require_approval(request.approval_request_id, 'member_change');
  IF request.basis = 'name_or_email' THEN
    PERFORM refuse('a name or an email alone does not prove who someone is');
  END IF;
  IF duplicate.chapter_id IS NOT NULL OR duplicate.chapter_status <> 'pending' THEN
    PERFORM refuse('a record with a Chapter ID or a membership history cannot be joined to another');
  END IF;
  IF kept.user_id IS NOT NULL AND duplicate.user_id IS NOT NULL THEN
    PERFORM refuse('both records have an account');
  END IF;
  IF NEW.account_moved <> (duplicate.user_id IS NOT NULL) THEN
    PERFORM refuse('the account must follow the person');
  END IF;
  IF EXISTS (SELECT 1 FROM member_merge WHERE duplicate_member_id = NEW.member_id OR member_id = NEW.duplicate_member_id) THEN
    PERFORM refuse('one of these records was already joined');
  END IF;
  IF EXISTS (
    SELECT 1 FROM verified_global_id a JOIN verified_global_id b ON a.global_id <> b.global_id
    WHERE a.member_id = NEW.member_id AND b.member_id = NEW.duplicate_member_id AND a.ended_at IS NULL AND b.ended_at IS NULL
  ) THEN
    PERFORM refuse('the records have different verified ICF Global IDs');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER member_merge_check BEFORE INSERT ON "member_merge"
  FOR EACH ROW EXECUTE FUNCTION check_member_merge();--> statement-breakpoint

-- Before this, an account could be linked once and never moved. Now an approved merge, and nothing else, may
-- take it off the duplicate.
DROP TRIGGER member_guard ON "member";--> statement-breakpoint
CREATE TRIGGER member_guard BEFORE UPDATE ON "member" FOR EACH ROW EXECUTE FUNCTION guard_row(
  'user_id', 'chapter_id?', 'full_name', 'contact_email', 'chapter_status', 'updated_at'
);--> statement-breakpoint
CREATE FUNCTION check_member_account() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  joined boolean;
BEGIN
  IF NEW.user_id IS NOT DISTINCT FROM OLD.user_id AND NEW.chapter_id IS NOT DISTINCT FROM OLD.chapter_id THEN
    RETURN NEW;
  END IF;
  joined := EXISTS (SELECT 1 FROM member_merge WHERE duplicate_member_id = NEW.id);
  IF OLD.user_id IS NOT NULL AND NEW.user_id IS DISTINCT FROM OLD.user_id AND (NEW.user_id IS NOT NULL OR NOT joined) THEN
    PERFORM refuse('member has details that cannot be changed');
  END IF;
  IF joined AND (NEW.user_id IS NOT NULL OR NEW.chapter_id IS NOT NULL) THEN
    PERFORM refuse('this record was joined to another');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER member_account BEFORE UPDATE ON "member"
  FOR EACH ROW EXECUTE FUNCTION check_member_account();--> statement-breakpoint

-- Nothing new is written to a joined record.
CREATE FUNCTION refuse_joined_member() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  -- Waits for a merge that is still running.
  PERFORM 1 FROM member WHERE id = NEW.member_id FOR SHARE;
  IF EXISTS (SELECT 1 FROM member_merge WHERE duplicate_member_id = NEW.member_id) THEN
    PERFORM refuse('this record was joined to another');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
DO $$
DECLARE
  target text;
BEGIN
  FOREACH target IN ARRAY ARRAY[
    'verified_global_id', 'verified_credential', 'global_status_check', 'affiliation_claim', 'membership_term',
    'invoice', 'member_request', 'member_invite'
  ] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT ON %I FOR EACH ROW EXECUTE FUNCTION refuse_joined_member()',
      target || '_joined', target);
  END LOOP;
END;
$$;--> statement-breakpoint

-- Chapter status ---------------------------------------------------------------------------------

-- Suspending, lifting and closing need an approved request for exactly that step (D28).
CREATE FUNCTION check_status_request() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  request member_request;
BEGIN
  IF NEW.from_status IS NOT NULL AND NEW.from_status <> 'pending'
    AND (NEW.from_status = 'suspended' OR NEW.to_status IN ('suspended', 'closed')) THEN
    SELECT * INTO request FROM member_request WHERE id = NEW.request_id FOR UPDATE;
    IF NOT FOUND OR request.kind <> 'chapter_status' OR request.member_id <> NEW.member_id
      OR request.value <> NEW.to_status OR request.old_value IS DISTINCT FROM NEW.from_status OR request.settled_at IS NOT NULL THEN
      PERFORM refuse('this status change needs its own approved request');
    END IF;
    PERFORM require_approval(request.approval_request_id, 'member_change');
  ELSIF NEW.request_id IS NOT NULL THEN
    PERFORM refuse('this status change does not follow from a request');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER chapter_status_change_request BEFORE INSERT ON "chapter_status_change"
  FOR EACH ROW EXECUTE FUNCTION check_status_request();--> statement-breakpoint

-- Accounts ---------------------------------------------------------------------------------------

CREATE FUNCTION check_member_invite() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NEW.answer IS NOT NULL THEN
    PERFORM refuse('an invitation starts without an answer');
  END IF;
  IF NEW.invited_by = NEW.user_id THEN
    PERFORM refuse('a person cannot offer a record to themselves');
  END IF;
  IF EXISTS (SELECT 1 FROM member WHERE (id = NEW.member_id AND user_id IS NOT NULL) OR user_id = NEW.user_id) THEN
    PERFORM refuse('the record or the account is already linked');
  END IF;
  IF NEW.request_id IS NOT NULL THEN
    PERFORM require_approval((SELECT approval_request_id FROM member_request
      WHERE id = NEW.request_id AND kind = 'link_account' AND member_id = NEW.member_id), 'member_change');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER member_invite_check BEFORE INSERT ON "member_invite"
  FOR EACH ROW EXECUTE FUNCTION check_member_invite();--> statement-breakpoint

CREATE FUNCTION check_email_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  IF NEW.settled_at IS NOT NULL OR NEW.new_email <> lower(btrim(NEW.new_email)) THEN
    PERFORM refuse('a new email address waits to be confirmed');
  END IF;
  IF NEW.request_id IS NOT NULL THEN
    PERFORM require_approval((SELECT r.approval_request_id FROM member_request r JOIN member m ON m.id = r.member_id
      WHERE r.id = NEW.request_id AND r.kind = 'recover_email' AND r.value = NEW.new_email AND m.user_id = NEW.user_id),
      'member_change');
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER email_change_check BEFORE INSERT ON "email_change"
  FOR EACH ROW EXECUTE FUNCTION check_email_change();
