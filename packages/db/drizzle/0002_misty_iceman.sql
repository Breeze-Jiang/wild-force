DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'knowledge_claims'::regclass AND contype = 'p') THEN
    ALTER TABLE "knowledge_claims" ADD PRIMARY KEY ("id");
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'knowledge_content_items'::regclass AND contype = 'p') THEN
    ALTER TABLE "knowledge_content_items" ADD PRIMARY KEY ("id");
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'knowledge_creators'::regclass AND contype = 'p') THEN
    ALTER TABLE "knowledge_creators" ADD PRIMARY KEY ("id");
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'knowledge_embeddings'::regclass AND contype = 'p') THEN
    ALTER TABLE "knowledge_embeddings" ADD PRIMARY KEY ("id");
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'knowledge_evidence_relations'::regclass AND contype = 'p') THEN
    ALTER TABLE "knowledge_evidence_relations" ADD PRIMARY KEY ("id");
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'knowledge_reviews'::regclass AND contype = 'p') THEN
    ALTER TABLE "knowledge_reviews" ADD PRIMARY KEY ("id");
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'knowledge_segments'::regclass AND contype = 'p') THEN
    ALTER TABLE "knowledge_segments" ADD PRIMARY KEY ("id");
  END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'knowledge_sources'::regclass AND contype = 'p') THEN
    ALTER TABLE "knowledge_sources" ADD PRIMARY KEY ("id");
  END IF;
END $$;
