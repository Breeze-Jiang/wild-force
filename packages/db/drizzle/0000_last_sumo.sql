CREATE TYPE "public"."knowledge_claim_risk" AS ENUM('ordinary', 'medical-high-risk');--> statement-breakpoint
CREATE TYPE "public"."knowledge_claim_type" AS ENUM('recommendation', 'explanation', 'technique', 'uncertainty', 'safety-boundary');--> statement-breakpoint
CREATE TYPE "public"."knowledge_content_availability" AS ENUM('available', 'access-blocked', 'unavailable');--> statement-breakpoint
CREATE TYPE "public"."knowledge_content_kind" AS ENUM('document', 'web-page', 'creator-work');--> statement-breakpoint
CREATE TYPE "public"."knowledge_content_review_state" AS ENUM('candidate', 'reviewed', 'published', 'rejected', 'retired');--> statement-breakpoint
CREATE TYPE "public"."knowledge_content_risk" AS ENUM('ordinary', 'medical-high-risk');--> statement-breakpoint
CREATE TYPE "public"."knowledge_creator_admission_state" AS ENUM('candidate', 'admitted', 'restricted', 'rejected', 'retired');--> statement-breakpoint
CREATE TYPE "public"."knowledge_evidence_strength" AS ENUM('high', 'moderate', 'limited', 'insufficient');--> statement-breakpoint
CREATE TYPE "public"."knowledge_evidence_tier" AS ENUM('A', 'B', 'C');--> statement-breakpoint
CREATE TYPE "public"."knowledge_extraction_method" AS ENUM('manual-entry', 'manual-transcription', 'permitted-excerpt', 'metadata-only');--> statement-breakpoint
CREATE TYPE "public"."knowledge_publication_state" AS ENUM('candidate', 'reviewed', 'published', 'rejected', 'retired');--> statement-breakpoint
CREATE TYPE "public"."knowledge_relation_type" AS ENUM('supports', 'qualifies', 'conflicts', 'demonstrates');--> statement-breakpoint
CREATE TYPE "public"."knowledge_review_action" AS ENUM('approve', 'restrict', 'reject', 'correct', 'retire', 'availability-check');--> statement-breakpoint
CREATE TYPE "public"."knowledge_reviewer_decision" AS ENUM('pending', 'approve', 'restrict', 'reject');--> statement-breakpoint
CREATE TYPE "public"."knowledge_segment_parent_type" AS ENUM('content-item', 'claim');--> statement-breakpoint
CREATE TYPE "public"."knowledge_publication_profile" AS ENUM('full', 'authority-core');--> statement-breakpoint
CREATE TYPE "public"."knowledge_source_kind" AS ENUM('official-web', 'guideline', 'position-stand', 'systematic-review', 'research');--> statement-breakpoint
CREATE TYPE "public"."knowledge_source_review_state" AS ENUM('candidate', 'admitted', 'rejected', 'retired');--> statement-breakpoint
CREATE TABLE "knowledge_active_pointer" (
	"singleton_id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"snapshot_version" text NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "knowledge_active_pointer_singleton_check" CHECK ("knowledge_active_pointer"."singleton_id" = 1)
);
--> statement-breakpoint
CREATE TABLE "knowledge_claims" (
	"id" text PRIMARY KEY NOT NULL,
	"statement_zh" text NOT NULL,
	"statement_original" text,
	"topic" text NOT NULL,
	"population" text[] NOT NULL,
	"conditions" text[] NOT NULL,
	"exclusions" text[] NOT NULL,
	"risk" "knowledge_claim_risk" NOT NULL,
	"claim_type" "knowledge_claim_type" NOT NULL,
	"evidence_strength" "knowledge_evidence_strength" NOT NULL,
	"publication_state" "knowledge_publication_state" NOT NULL,
	"reviewer_decision" "knowledge_reviewer_decision" NOT NULL,
	"single_source_rationale" text,
	"search_keywords" text[] NOT NULL,
	"synonyms" text[] NOT NULL,
	"related_movement_ids" text[] NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "knowledge_claims_id_format" CHECK ("knowledge_claims"."id" ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
	CONSTRAINT "knowledge_claims_nonempty_population" CHECK (cardinality("knowledge_claims"."population") > 0),
	CONSTRAINT "knowledge_claims_nonempty_keywords" CHECK (cardinality("knowledge_claims"."search_keywords") > 0),
	CONSTRAINT "knowledge_claims_published_safety" CHECK (("knowledge_claims"."publication_state" <> 'published') or ("knowledge_claims"."risk" = 'ordinary' and "knowledge_claims"."evidence_strength" <> 'insufficient' and "knowledge_claims"."reviewer_decision" in ('approve', 'restrict')))
);
--> statement-breakpoint
CREATE TABLE "knowledge_content_items" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"published_at" timestamp with time zone,
	"original_url" text NOT NULL,
	"availability" "knowledge_content_availability" NOT NULL,
	"excerpt" text,
	"summary_zh" text NOT NULL,
	"content_fingerprint" text NOT NULL,
	"extraction_method" "knowledge_extraction_method" NOT NULL,
	"commercial_content" boolean NOT NULL,
	"risk" "knowledge_content_risk" NOT NULL,
	"review_state" "knowledge_content_review_state" NOT NULL,
	"content_kind" "knowledge_content_kind" NOT NULL,
	"source_id" text,
	"creator_id" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "knowledge_content_items_id_format" CHECK ("knowledge_content_items"."id" ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
	CONSTRAINT "knowledge_content_items_https_url" CHECK ("knowledge_content_items"."original_url" ~ '^https://'),
	CONSTRAINT "knowledge_content_items_origin_check" CHECK ((
        ("knowledge_content_items"."content_kind" in ('document', 'web-page') and "knowledge_content_items"."source_id" is not null and "knowledge_content_items"."creator_id" is null)
        or
        ("knowledge_content_items"."content_kind" = 'creator-work' and "knowledge_content_items"."creator_id" is not null and "knowledge_content_items"."source_id" is null)
      ))
);
--> statement-breakpoint
CREATE TABLE "knowledge_creators" (
	"id" text PRIMARY KEY NOT NULL,
	"platform" text NOT NULL,
	"display_name" text NOT NULL,
	"platform_user_id" text NOT NULL,
	"canonical_profile_url" text NOT NULL,
	"profile_fingerprint" text NOT NULL,
	"identity_verification_method" text NOT NULL,
	"professional_background_refs" text[] NOT NULL,
	"reviewed_topic_scope" text[] NOT NULL,
	"admission_state" "knowledge_creator_admission_state" NOT NULL,
	"restriction_reasons" text[] NOT NULL,
	"commercial_separation_assessment" text NOT NULL,
	"sample_audit_work_ids" text[] NOT NULL,
	"reviewer" text NOT NULL,
	"reviewed_at" timestamp with time zone,
	"next_review_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "knowledge_creators_id_format" CHECK ("knowledge_creators"."id" ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
	CONSTRAINT "knowledge_creators_https_url" CHECK ("knowledge_creators"."canonical_profile_url" ~ '^https://')
);
--> statement-breakpoint
CREATE TABLE "knowledge_evidence_relations" (
	"id" text PRIMARY KEY NOT NULL,
	"claim_id" text NOT NULL,
	"content_item_id" text NOT NULL,
	"relation" "knowledge_relation_type" NOT NULL,
	"supported_scope" text NOT NULL,
	"evidence_excerpt" text NOT NULL,
	"reviewer_note" text NOT NULL,
	"evidence_tier" "knowledge_evidence_tier" NOT NULL,
	"verified_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "knowledge_evidence_relations_id_format" CHECK ("knowledge_evidence_relations"."id" ~ '^[a-z0-9][a-z0-9-]{0,63}$')
);
--> statement-breakpoint
CREATE TABLE "knowledge_review_targets" (
	"review_id" text NOT NULL,
	"record_type" text NOT NULL,
	"record_id" text NOT NULL,
	CONSTRAINT "knowledge_review_targets_review_id_record_type_record_id_pk" PRIMARY KEY("review_id","record_type","record_id")
);
--> statement-breakpoint
CREATE TABLE "knowledge_reviews" (
	"id" text PRIMARY KEY NOT NULL,
	"actor" text NOT NULL,
	"action" "knowledge_review_action" NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "knowledge_reviews_id_format" CHECK ("knowledge_reviews"."id" ~ '^[a-z0-9][a-z0-9-]{0,63}$')
);
--> statement-breakpoint
CREATE TABLE "knowledge_segments" (
	"id" text PRIMARY KEY NOT NULL,
	"parent_type" "knowledge_segment_parent_type" NOT NULL,
	"parent_id" text NOT NULL,
	"snapshot_version" text NOT NULL,
	"locale" text NOT NULL,
	"ordinal" integer NOT NULL,
	"text" text NOT NULL,
	"source_fingerprint" text NOT NULL,
	"segmenter_version" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "knowledge_segments_id_format" CHECK ("knowledge_segments"."id" ~ '^[a-z0-9][a-z0-9-]{0,63}$')
);
--> statement-breakpoint
CREATE TABLE "knowledge_snapshot_fingerprints" (
	"snapshot_version" text NOT NULL,
	"record_type" text NOT NULL,
	"record_id" text NOT NULL,
	"fingerprint" text NOT NULL,
	CONSTRAINT "knowledge_snapshot_fingerprints_snapshot_version_record_type_record_id_pk" PRIMARY KEY("snapshot_version","record_type","record_id")
);
--> statement-breakpoint
CREATE TABLE "knowledge_snapshot_records" (
	"snapshot_version" text NOT NULL,
	"record_type" text NOT NULL,
	"record_id" text NOT NULL,
	"ordinal" integer NOT NULL,
	CONSTRAINT "knowledge_snapshot_records_snapshot_version_record_type_record_id_pk" PRIMARY KEY("snapshot_version","record_type","record_id")
);
--> statement-breakpoint
CREATE TABLE "knowledge_snapshots" (
	"version" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"schema_version" text NOT NULL,
	"publication_profile" "knowledge_publication_profile" NOT NULL,
	"previous_version" text,
	"validation_summary" jsonb NOT NULL,
	"snapshot_fingerprint" text NOT NULL,
	CONSTRAINT "knowledge_snapshots_version_format" CHECK ("knowledge_snapshots"."version" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[.][0-9]+$')
);
--> statement-breakpoint
CREATE TABLE "knowledge_sources" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" "knowledge_source_kind" NOT NULL,
	"tier" "knowledge_evidence_tier" NOT NULL,
	"authors_or_institution" text[] NOT NULL,
	"title" text NOT NULL,
	"original_url" text NOT NULL,
	"publication_label" text,
	"language" text NOT NULL,
	"publisher_domain" text NOT NULL,
	"retrieved_at" timestamp with time zone NOT NULL,
	"last_verified_at" timestamp with time zone NOT NULL,
	"content_fingerprint" text NOT NULL,
	"license_use_note" text NOT NULL,
	"full_content_storage_permitted" boolean NOT NULL,
	"review_state" "knowledge_source_review_state" NOT NULL,
	"population" text[] NOT NULL,
	"geography" text[] NOT NULL,
	"applicability" text[] NOT NULL,
	"topic_tags" text[] NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "knowledge_sources_id_format" CHECK ("knowledge_sources"."id" ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
	CONSTRAINT "knowledge_sources_https_url" CHECK ("knowledge_sources"."original_url" ~ '^https://'),
	CONSTRAINT "knowledge_sources_nonempty_authors" CHECK (cardinality("knowledge_sources"."authors_or_institution") > 0),
	CONSTRAINT "knowledge_sources_nonempty_topics" CHECK (cardinality("knowledge_sources"."topic_tags") > 0)
);
--> statement-breakpoint
ALTER TABLE "knowledge_active_pointer" ADD CONSTRAINT "knowledge_active_pointer_snapshot_version_knowledge_snapshots_version_fk" FOREIGN KEY ("snapshot_version") REFERENCES "public"."knowledge_snapshots"("version") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_content_items" ADD CONSTRAINT "knowledge_content_items_source_id_knowledge_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."knowledge_sources"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_content_items" ADD CONSTRAINT "knowledge_content_items_creator_id_knowledge_creators_id_fk" FOREIGN KEY ("creator_id") REFERENCES "public"."knowledge_creators"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_evidence_relations" ADD CONSTRAINT "knowledge_evidence_relations_claim_id_knowledge_claims_id_fk" FOREIGN KEY ("claim_id") REFERENCES "public"."knowledge_claims"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_evidence_relations" ADD CONSTRAINT "knowledge_evidence_relations_content_item_id_knowledge_content_items_id_fk" FOREIGN KEY ("content_item_id") REFERENCES "public"."knowledge_content_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_review_targets" ADD CONSTRAINT "knowledge_review_targets_review_id_knowledge_reviews_id_fk" FOREIGN KEY ("review_id") REFERENCES "public"."knowledge_reviews"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_segments" ADD CONSTRAINT "knowledge_segments_snapshot_version_knowledge_snapshots_version_fk" FOREIGN KEY ("snapshot_version") REFERENCES "public"."knowledge_snapshots"("version") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_snapshot_fingerprints" ADD CONSTRAINT "knowledge_snapshot_fingerprints_snapshot_version_knowledge_snapshots_version_fk" FOREIGN KEY ("snapshot_version") REFERENCES "public"."knowledge_snapshots"("version") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_snapshot_records" ADD CONSTRAINT "knowledge_snapshot_records_snapshot_version_knowledge_snapshots_version_fk" FOREIGN KEY ("snapshot_version") REFERENCES "public"."knowledge_snapshots"("version") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_snapshots" ADD CONSTRAINT "knowledge_snapshots_previous_version_knowledge_snapshots_version_fk" FOREIGN KEY ("previous_version") REFERENCES "public"."knowledge_snapshots"("version") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "knowledge_claims_topic_state_idx" ON "knowledge_claims" USING btree ("topic","publication_state");--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_content_items_content_fingerprint_unique" ON "knowledge_content_items" USING btree ("content_fingerprint");--> statement-breakpoint
CREATE INDEX "knowledge_content_items_review_state_idx" ON "knowledge_content_items" USING btree ("review_state");--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_creators_platform_user_unique" ON "knowledge_creators" USING btree ("platform","platform_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_creators_profile_fingerprint_unique" ON "knowledge_creators" USING btree ("profile_fingerprint");--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_evidence_relations_unique" ON "knowledge_evidence_relations" USING btree ("claim_id","content_item_id","relation");--> statement-breakpoint
CREATE INDEX "knowledge_evidence_relations_claim_idx" ON "knowledge_evidence_relations" USING btree ("claim_id");--> statement-breakpoint
CREATE INDEX "knowledge_review_targets_record_idx" ON "knowledge_review_targets" USING btree ("record_type","record_id");--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_segments_position_unique" ON "knowledge_segments" USING btree ("snapshot_version","parent_type","parent_id","ordinal","segmenter_version");--> statement-breakpoint
CREATE INDEX "knowledge_segments_parent_idx" ON "knowledge_segments" USING btree ("parent_type","parent_id","snapshot_version");--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_snapshot_fingerprints_global_record_unique" ON "knowledge_snapshot_fingerprints" USING btree ("snapshot_version","record_id");--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_snapshot_records_ordinal_unique" ON "knowledge_snapshot_records" USING btree ("snapshot_version","record_type","ordinal");--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_snapshot_records_global_record_unique" ON "knowledge_snapshot_records" USING btree ("snapshot_version","record_id");--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_snapshots_fingerprint_unique" ON "knowledge_snapshots" USING btree ("snapshot_fingerprint");--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_sources_content_fingerprint_unique" ON "knowledge_sources" USING btree ("content_fingerprint");--> statement-breakpoint
CREATE INDEX "knowledge_sources_review_state_idx" ON "knowledge_sources" USING btree ("review_state");
