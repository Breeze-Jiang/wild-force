-- The knowledge contract permits stable kebab-case IDs without a 64-byte cap.
-- Existing authority-core review/relation IDs exceed the original limit.
ALTER TABLE "knowledge_sources" DROP CONSTRAINT IF EXISTS "knowledge_sources_id_format";
ALTER TABLE "knowledge_sources"
  ADD CONSTRAINT "knowledge_sources_id_format" CHECK ("knowledge_sources"."id" ~ '^[a-z0-9][a-z0-9-]{0,255}$');
ALTER TABLE "knowledge_creators" DROP CONSTRAINT IF EXISTS "knowledge_creators_id_format";
ALTER TABLE "knowledge_creators"
  ADD CONSTRAINT "knowledge_creators_id_format" CHECK ("knowledge_creators"."id" ~ '^[a-z0-9][a-z0-9-]{0,255}$');
ALTER TABLE "knowledge_content_items" DROP CONSTRAINT IF EXISTS "knowledge_content_items_id_format";
ALTER TABLE "knowledge_content_items"
  ADD CONSTRAINT "knowledge_content_items_id_format" CHECK ("knowledge_content_items"."id" ~ '^[a-z0-9][a-z0-9-]{0,255}$');
ALTER TABLE "knowledge_claims" DROP CONSTRAINT IF EXISTS "knowledge_claims_id_format";
ALTER TABLE "knowledge_claims"
  ADD CONSTRAINT "knowledge_claims_id_format" CHECK ("knowledge_claims"."id" ~ '^[a-z0-9][a-z0-9-]{0,255}$');
ALTER TABLE "knowledge_evidence_relations" DROP CONSTRAINT IF EXISTS "knowledge_evidence_relations_id_format";
ALTER TABLE "knowledge_evidence_relations"
  ADD CONSTRAINT "knowledge_evidence_relations_id_format" CHECK ("knowledge_evidence_relations"."id" ~ '^[a-z0-9][a-z0-9-]{0,255}$');
ALTER TABLE "knowledge_reviews" DROP CONSTRAINT IF EXISTS "knowledge_reviews_id_format";
ALTER TABLE "knowledge_reviews"
  ADD CONSTRAINT "knowledge_reviews_id_format" CHECK ("knowledge_reviews"."id" ~ '^[a-z0-9][a-z0-9-]{0,255}$');
ALTER TABLE "knowledge_segments" DROP CONSTRAINT IF EXISTS "knowledge_segments_id_format";
ALTER TABLE "knowledge_segments"
  ADD CONSTRAINT "knowledge_segments_id_format" CHECK ("knowledge_segments"."id" ~ '^[a-z0-9][a-z0-9-]{0,255}$');
ALTER TABLE "knowledge_embeddings" DROP CONSTRAINT IF EXISTS "knowledge_embeddings_id_format";
ALTER TABLE "knowledge_embeddings"
  ADD CONSTRAINT "knowledge_embeddings_id_format" CHECK ("knowledge_embeddings"."id" ~ '^[a-z0-9][a-z0-9-]{0,255}$');

ALTER TABLE "knowledge_review_targets"
  ADD COLUMN IF NOT EXISTS "ordinal" integer NOT NULL DEFAULT 0;
ALTER TABLE "knowledge_reviews"
  ADD COLUMN IF NOT EXISTS "occurred_at_original" text;
