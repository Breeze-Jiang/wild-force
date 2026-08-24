-- Persistent account feedback and submission audit records.
-- This migration is additive and localhost-test-only; formal runtime remains No-Go.
CREATE TABLE "feedback_submissions" (
  "feedback_id" text PRIMARY KEY NOT NULL,
  "account_id" text NOT NULL,
  "answer_id" text NOT NULL,
  "conversation_id" text,
  "question" text NOT NULL,
  "answer" text NOT NULL,
  "vote" text NOT NULL,
  "reasons" jsonb NOT NULL,
  "note" text NOT NULL,
  "sources" jsonb NOT NULL,
  "model_version" text NOT NULL,
  "knowledge_version" text NOT NULL,
  "purpose_acknowledged" boolean NOT NULL,
  "submitted_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "feedback_submissions_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "feedback_submissions_vote_check" CHECK ("vote" in ('up', 'down')),
  CONSTRAINT "feedback_submissions_question_length" CHECK (length(trim("question")) between 1 and 2000),
  CONSTRAINT "feedback_submissions_answer_length" CHECK (length(trim("answer")) between 1 and 12000),
  CONSTRAINT "feedback_submissions_reasons_array" CHECK (jsonb_typeof("reasons") = 'array'),
  CONSTRAINT "feedback_submissions_sources_array" CHECK (jsonb_typeof("sources") = 'array'),
  CONSTRAINT "feedback_submissions_purpose_check" CHECK ("purpose_acknowledged" = true),
  CONSTRAINT "feedback_submissions_knowledge_version_check" CHECK ("knowledge_version" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[.][0-9]+$')
);
--> statement-breakpoint
CREATE TABLE "feedback_audits" (
  "audit_id" text PRIMARY KEY NOT NULL,
  "feedback_id" text NOT NULL,
  "account_id" text NOT NULL,
  "action" text NOT NULL,
  "occurred_at" timestamp with time zone NOT NULL,
  CONSTRAINT "feedback_audits_feedback_id_fk" FOREIGN KEY ("feedback_id") REFERENCES "public"."feedback_submissions"("feedback_id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "feedback_audits_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action,
  CONSTRAINT "feedback_audits_action_check" CHECK ("action" = 'submitted')
);
--> statement-breakpoint
CREATE UNIQUE INDEX "feedback_audits_feedback_unique" ON "feedback_audits" USING btree ("feedback_id");
--> statement-breakpoint
CREATE INDEX "feedback_submissions_account_created_idx" ON "feedback_submissions" USING btree ("account_id", "created_at");
--> statement-breakpoint
CREATE INDEX "feedback_audits_account_occurred_idx" ON "feedback_audits" USING btree ("account_id", "occurred_at");
