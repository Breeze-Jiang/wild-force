import assert from 'node:assert/strict';
import { access, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
const databaseRoot = path.join(repositoryRoot, 'packages', 'db');
const drizzleRoot = path.join(databaseRoot, 'drizzle');

await access(path.join(databaseRoot, 'src', 'schema.ts'));
await access(path.join(databaseRoot, 'drizzle.config.ts'));

const migrationFiles = (await readdir(drizzleRoot))
  .filter((entry) => entry.endsWith('.sql'))
  .sort();
assert.ok(migrationFiles.length > 0, 'database schema must have a generated SQL migration');
const migration = await Promise.all(
  migrationFiles.map((file) => readFile(path.join(drizzleRoot, file), 'utf8')),
).then((files) => files.join('\n'));

const requiredTables = [
  'knowledge_sources',
  'knowledge_creators',
  'knowledge_content_items',
  'knowledge_claims',
  'knowledge_evidence_relations',
  'knowledge_reviews',
  'knowledge_review_targets',
  'knowledge_snapshots',
  'knowledge_snapshot_records',
  'knowledge_snapshot_fingerprints',
  'knowledge_active_pointer',
  'knowledge_segments',
  'knowledge_embeddings',
  'user',
  'session',
  'account',
  'verification',
  'auth_allowlist',
  'auth_quota_buckets',
  'auth_quota_idempotency_keys',
  'history_conversations',
  'history_turns',
  'history_answer_versions',
  'history_answer_version_reservations',
  'feedback_submissions',
  'feedback_audits',
];
for (const table of requiredTables) {
  assert.match(migration, new RegExp(`CREATE TABLE "${table}"`), `${table} is missing`);
}

for (const table of [
  'knowledge_sources',
  'knowledge_creators',
  'knowledge_content_items',
  'knowledge_claims',
  'knowledge_evidence_relations',
  'knowledge_reviews',
  'knowledge_segments',
  'knowledge_embeddings',
  'user',
  'session',
  'account',
  'verification',
  'auth_allowlist',
]) {
  assert.match(
    migration,
    new RegExp('CREATE TABLE "' + table + '" \\([\\s\\S]*?"id" text PRIMARY KEY NOT NULL'),
    table + ' must expose a primary key for stable id references',
  );
}
assert.match(
  migration,
  /CREATE TABLE "auth_quota_buckets"[\s\S]*?"bucket_id" text PRIMARY KEY NOT NULL/,
  'auth_quota_buckets must expose bucket_id as its primary key',
);
assert.match(
  migration,
  /CONSTRAINT "auth_quota_idempotency_keys_pk" PRIMARY KEY\("bucket_id", "idempotency_key"\)/,
  'auth_quota_idempotency_keys must expose a composite primary key',
);

for (const constraint of [
  'knowledge_content_items_origin_check',
  'knowledge_claims_published_safety',
  'knowledge_active_pointer_singleton_check',
  'knowledge_snapshot_records_global_record_unique',
  'knowledge_embeddings_dimensions_check',
  'knowledge_embeddings_distance_metric_check',
  'user_email_nonempty',
  'account_provider_account_unique',
  'account_user_id_user_id_fk',
  'session_user_id_user_id_fk',
  'session_token_unique',
  'user_email_unique',
  'verification_identifier_value_unique',
  'auth_allowlist_identifier_unique',
  'auth_allowlist_channel_check',
  'auth_allowlist_status_check',
  'auth_allowlist_identifier_nonempty',
  'auth_quota_identity_check',
  'auth_quota_limit_positive',
  'auth_quota_used_range',
  'auth_quota_window_order',
  'auth_quota_idempotency_key_nonempty',
  'auth_quota_idempotency_keys_bucket_id_fk',
  'auth_quota_idempotency_keys_pk',
  'history_conversations_id_format',
  'history_conversations_title_check',
  'history_conversations_status_check',
  'history_conversations_updated_order',
  'history_conversations_deleted_state',
  'history_conversations_account_id_fk',
  'history_turns_pk',
  'history_turns_id_format',
  'history_turns_ordinal_check',
  'history_turns_question_length',
  'history_turns_answer_length',
  'history_turns_citations_array',
  'history_turns_outcome_check',
  'history_turns_conversation_ordinal_unique',
  'history_turns_conversation_id_fk',
  'history_conversations_account_unique',
  'history_turns_selected_answer_version_id_format',
  'history_turns_selected_answer_version_fk',
  'history_answer_versions_pk',
  'history_answer_versions_ordinal_unique',
  'history_answer_versions_id_format',
  'history_answer_versions_ordinal_check',
  'history_answer_versions_answer_length',
  'history_answer_versions_citations_array',
  'history_answer_versions_outcome_check',
  'history_answer_versions_turn_fk',
  'history_answer_version_reservations_pk',
  'history_answer_version_reservations_request_id_format',
  'history_answer_version_reservations_expiry_order',
  'history_answer_version_reservations_turn_fk',
  'history_answer_version_reservations_account_fk',
  'history_answer_version_reservations_conversation_account_fk',
  'feedback_submissions_account_id_fk',
  'feedback_submissions_vote_check',
  'feedback_submissions_question_length',
  'feedback_submissions_answer_length',
  'feedback_submissions_reasons_array',
  'feedback_submissions_sources_array',
  'feedback_submissions_purpose_check',
  'feedback_submissions_knowledge_version_check',
  'feedback_audits_feedback_id_fk',
  'feedback_audits_account_id_fk',
  'feedback_audits_action_check',
  'feedback_audits_feedback_unique',
]) {
  assert.match(migration, new RegExp(constraint), `${constraint} is missing`);
}

assert.match(migration, /CREATE EXTENSION IF NOT EXISTS vector/, 'pgvector extension guard is missing');
assert.match(migration, /USING hnsw \("embedding" vector_cosine_ops\)/, 'cosine HNSW index is missing');
const vectorDimensions = [...migration.matchAll(/vector\((\d+)\)/g)].map((match) => match[1]);
assert.deepEqual(vectorDimensions, ['1536'], 'only the approved vector(1536) dimension may be migrated');
assert.doesNotMatch(migration, /DROP TABLE|DROP TYPE/, 'initial migration must be additive');
assert.match(
  migration,
  /history_turns_selected_answer_version_fk[\s\S]*?DEFERRABLE INITIALLY DEFERRED/,
  'selected answer version foreign key must permit atomic turn/version insertion',
);

console.log(`✓ database schema migration is present and guarded (${migrationFiles.length} file${migrationFiles.length === 1 ? '' : 's'})`);
