CREATE EXTENSION IF NOT EXISTS vector;--> statement-breakpoint
CREATE TABLE "knowledge_embeddings" (
	"id" text PRIMARY KEY NOT NULL,
	"segment_id" text NOT NULL,
	"provider" text NOT NULL,
	"model_id" text NOT NULL,
	"model_version" text NOT NULL,
	"dimensions" smallint NOT NULL,
	"distance_metric" text NOT NULL,
	"generated_at" timestamp with time zone NOT NULL,
	"embedding" vector(1536) NOT NULL,
	"embedding_fingerprint" text NOT NULL,
	CONSTRAINT "knowledge_embeddings_id_format" CHECK ("knowledge_embeddings"."id" ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
	CONSTRAINT "knowledge_embeddings_dimensions_check" CHECK ("knowledge_embeddings"."dimensions" = 1536),
	CONSTRAINT "knowledge_embeddings_distance_metric_check" CHECK ("knowledge_embeddings"."distance_metric" = 'cosine')
);
--> statement-breakpoint
ALTER TABLE "knowledge_embeddings" ADD CONSTRAINT "knowledge_embeddings_segment_id_knowledge_segments_id_fk" FOREIGN KEY ("segment_id") REFERENCES "public"."knowledge_segments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_embeddings_fingerprint_unique" ON "knowledge_embeddings" USING btree ("embedding_fingerprint");--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_embeddings_segment_model_unique" ON "knowledge_embeddings" USING btree ("segment_id","provider","model_id","model_version");--> statement-breakpoint
CREATE INDEX "knowledge_embeddings_hnsw_cosine_idx" ON "knowledge_embeddings" USING hnsw ("embedding" vector_cosine_ops) WITH (m=16,ef_construction=200);--> statement-breakpoint
CREATE INDEX "knowledge_embeddings_segment_idx" ON "knowledge_embeddings" USING btree ("segment_id");
