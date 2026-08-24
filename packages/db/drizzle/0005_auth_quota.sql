-- Persistent server quota buckets and per-window idempotency keys.
-- This migration is additive and is applied transactionally by the
-- provider-neutral migrator; production runtime connection remains No-Go.
CREATE TABLE "auth_quota_buckets" (
	"bucket_id" text PRIMARY KEY NOT NULL,
	"identity" text NOT NULL,
	"quota_limit" integer NOT NULL,
	"used" integer DEFAULT 0 NOT NULL,
	"reset_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_quota_identity_check" CHECK ("identity" in ('guest', 'account')),
	CONSTRAINT "auth_quota_limit_positive" CHECK ("quota_limit" > 0),
	CONSTRAINT "auth_quota_used_range" CHECK ("used" >= 0 AND "used" <= "quota_limit"),
	CONSTRAINT "auth_quota_window_order" CHECK ("reset_at" > "updated_at")
);
--> statement-breakpoint
CREATE TABLE "auth_quota_idempotency_keys" (
	"bucket_id" text NOT NULL,
	"idempotency_key" text NOT NULL,
	CONSTRAINT "auth_quota_idempotency_keys_pk" PRIMARY KEY("bucket_id", "idempotency_key"),
	CONSTRAINT "auth_quota_idempotency_key_nonempty" CHECK (length(trim("idempotency_key")) > 0)
);
--> statement-breakpoint
ALTER TABLE "auth_quota_idempotency_keys" ADD CONSTRAINT "auth_quota_idempotency_keys_bucket_id_fk"
	FOREIGN KEY ("bucket_id") REFERENCES "public"."auth_quota_buckets"("bucket_id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "auth_quota_buckets_reset_at_idx" ON "auth_quota_buckets" USING btree ("reset_at");
--> statement-breakpoint
CREATE INDEX "auth_quota_idempotency_keys_bucket_idx" ON "auth_quota_idempotency_keys" USING btree ("bucket_id");
