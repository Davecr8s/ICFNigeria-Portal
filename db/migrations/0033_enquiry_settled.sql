ALTER TABLE "contact_enquiry" ADD COLUMN "settled_as" text;--> statement-breakpoint
ALTER TABLE "contact_enquiry" ADD COLUMN "settled_by" text;--> statement-breakpoint
ALTER TABLE "contact_enquiry" ADD CONSTRAINT "contact_enquiry_settled_by_user_id_fk" FOREIGN KEY ("settled_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contact_enquiry_open_idx" ON "contact_enquiry" USING btree ("created_at") WHERE "contact_enquiry"."erased_at" is null;--> statement-breakpoint
ALTER TABLE "contact_enquiry" ADD CONSTRAINT "contact_enquiry_ending" CHECK ("contact_enquiry"."settled_as" in ('answered', 'spam'));--> statement-breakpoint
ALTER TABLE "contact_enquiry" ADD CONSTRAINT "contact_enquiry_settled" CHECK (("contact_enquiry"."settled_as" is null) = ("contact_enquiry"."settled_by" is null) and ("contact_enquiry"."settled_as" is null or "contact_enquiry"."erased_at" is not null));--> statement-breakpoint

-- Hand-written. The same rule as in migration 0030, with the two new columns: they can be filled in only when the words go.
CREATE OR REPLACE TRIGGER contact_enquiry_guard BEFORE UPDATE ON contact_enquiry
  FOR EACH ROW EXECUTE FUNCTION guard_row('full_name', 'email', 'phone', 'subject', 'message', 'erased_at?', 'settled_as?', 'settled_by?');
