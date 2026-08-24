-- Account conversation history storage. This migration is additive and is
-- executed transactionally; production runtime connection remains No-Go.
CREATE TABLE "history_conversations" (
	"conversation_id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"title" text NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "history_conversations_id_format" CHECK ("conversation_id" ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$'),
	CONSTRAINT "history_conversations_title_check" CHECK (length(trim("title")) between 1 and 200),
	CONSTRAINT "history_conversations_status_check" CHECK ("status" in ('active', 'deleted')),
	CONSTRAINT "history_conversations_updated_order" CHECK ("updated_at" >= "created_at"),
	CONSTRAINT "history_conversations_deleted_state" CHECK (("status" = 'active' and "deleted_at" is null) or ("status" = 'deleted' and "deleted_at" = "updated_at"))
);
--> statement-breakpoint
ALTER TABLE "history_conversations" ADD CONSTRAINT "history_conversations_account_id_fk"
	FOREIGN KEY ("account_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "history_conversations_account_updated_idx" ON "history_conversations" USING btree ("account_id", "updated_at" DESC);
--> statement-breakpoint
CREATE TABLE "history_turns" (
	"conversation_id" text NOT NULL,
	"turn_id" text NOT NULL,
	"ordinal" integer NOT NULL,
	"question" text NOT NULL,
	"answer" text NOT NULL,
	"citations" jsonb NOT NULL,
	"outcome" text NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "history_turns_pk" PRIMARY KEY("conversation_id", "turn_id"),
	CONSTRAINT "history_turns_id_format" CHECK ("turn_id" ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$'),
	CONSTRAINT "history_turns_ordinal_check" CHECK ("ordinal" between 0 and 99),
	CONSTRAINT "history_turns_question_length" CHECK (length(trim("question")) between 1 and 2000),
	CONSTRAINT "history_turns_answer_length" CHECK (length(trim("answer")) between 1 and 12000),
	CONSTRAINT "history_turns_citations_array" CHECK (jsonb_typeof("citations") = 'array'),
	CONSTRAINT "history_turns_outcome_check" CHECK ("outcome" in ('answered', 'model-supplement', 'medical-safety-boundary', 'insufficient-evidence')),
	CONSTRAINT "history_turns_conversation_ordinal_unique" UNIQUE ("conversation_id", "ordinal")
);
--> statement-breakpoint
ALTER TABLE "history_turns" ADD CONSTRAINT "history_turns_conversation_id_fk"
	FOREIGN KEY ("conversation_id") REFERENCES "public"."history_conversations"("conversation_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "history_turns_conversation_ordinal_idx" ON "history_turns" USING btree ("conversation_id", "ordinal");
