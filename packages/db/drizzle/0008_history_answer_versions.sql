-- Normalize answer versions while preserving the selected answer mirror on
-- history_turns for rollback compatibility. The migration runner wraps this
-- expand/backfill/enforce sequence in one transaction.
ALTER TABLE "history_conversations" ADD CONSTRAINT "history_conversations_account_unique"
	UNIQUE ("conversation_id", "account_id");
--> statement-breakpoint
CREATE TABLE "history_answer_versions" (
	"conversation_id" text NOT NULL,
	"turn_id" text NOT NULL,
	"answer_version_id" text NOT NULL,
	"ordinal" integer NOT NULL,
	"answer" text NOT NULL,
	"citations" jsonb NOT NULL,
	"outcome" text NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "history_answer_versions_pk" PRIMARY KEY("conversation_id", "turn_id", "answer_version_id"),
	CONSTRAINT "history_answer_versions_ordinal_unique" UNIQUE("conversation_id", "turn_id", "ordinal"),
	CONSTRAINT "history_answer_versions_id_format" CHECK ("answer_version_id" ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$'),
	CONSTRAINT "history_answer_versions_ordinal_check" CHECK ("ordinal" between 0 and 9),
	CONSTRAINT "history_answer_versions_answer_length" CHECK (length(trim("answer")) between 1 and 12000),
	CONSTRAINT "history_answer_versions_citations_array" CHECK (jsonb_typeof("citations") = 'array'),
	CONSTRAINT "history_answer_versions_outcome_check" CHECK ("outcome" in ('answered', 'model-supplement', 'medical-safety-boundary', 'insufficient-evidence'))
);
--> statement-breakpoint
ALTER TABLE "history_answer_versions" ADD CONSTRAINT "history_answer_versions_turn_fk"
	FOREIGN KEY ("conversation_id", "turn_id") REFERENCES "public"."history_turns"("conversation_id", "turn_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "history_answer_versions_turn_ordinal_idx" ON "history_answer_versions" USING btree ("conversation_id", "turn_id", "ordinal");
--> statement-breakpoint
ALTER TABLE "history_turns" ADD COLUMN "selected_answer_version_id" text;
--> statement-breakpoint
INSERT INTO "history_answer_versions" (
	"conversation_id", "turn_id", "answer_version_id", "ordinal", "answer", "citations", "outcome", "metadata", "created_at"
)
SELECT
	"conversation_id", "turn_id", "turn_id", 0, "answer", "citations", "outcome", "metadata", "created_at"
FROM "history_turns"
ON CONFLICT ("conversation_id", "turn_id", "answer_version_id") DO NOTHING;
--> statement-breakpoint
UPDATE "history_turns"
SET "selected_answer_version_id" = "turn_id"
WHERE "selected_answer_version_id" IS NULL;
--> statement-breakpoint
ALTER TABLE "history_turns" ALTER COLUMN "selected_answer_version_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "history_turns" ADD CONSTRAINT "history_turns_selected_answer_version_id_format"
	CHECK ("selected_answer_version_id" ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$');
--> statement-breakpoint
ALTER TABLE "history_turns" ADD CONSTRAINT "history_turns_selected_answer_version_fk"
	FOREIGN KEY ("conversation_id", "turn_id", "selected_answer_version_id") REFERENCES "public"."history_answer_versions"("conversation_id", "turn_id", "answer_version_id") ON DELETE restrict ON UPDATE no action DEFERRABLE INITIALLY DEFERRED;
--> statement-breakpoint
CREATE TABLE "history_answer_version_reservations" (
	"conversation_id" text NOT NULL,
	"turn_id" text NOT NULL,
	"client_request_id" text NOT NULL,
	"account_id" text NOT NULL,
	"reserved_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "history_answer_version_reservations_pk" PRIMARY KEY("conversation_id", "turn_id", "client_request_id"),
	CONSTRAINT "history_answer_version_reservations_request_id_format" CHECK ("client_request_id" ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$'),
	CONSTRAINT "history_answer_version_reservations_expiry_order" CHECK ("expires_at" > "reserved_at")
);
--> statement-breakpoint
ALTER TABLE "history_answer_version_reservations" ADD CONSTRAINT "history_answer_version_reservations_turn_fk"
	FOREIGN KEY ("conversation_id", "turn_id") REFERENCES "public"."history_turns"("conversation_id", "turn_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "history_answer_version_reservations" ADD CONSTRAINT "history_answer_version_reservations_account_fk"
	FOREIGN KEY ("account_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "history_answer_version_reservations" ADD CONSTRAINT "history_answer_version_reservations_conversation_account_fk"
	FOREIGN KEY ("conversation_id", "account_id") REFERENCES "public"."history_conversations"("conversation_id", "account_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "history_answer_version_reservations_expiry_idx" ON "history_answer_version_reservations" USING btree ("conversation_id", "turn_id", "expires_at");
