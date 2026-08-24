import { getTableName } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import {
  authAccounts,
  authAllowlist,
  authQuotaBuckets,
  authQuotaIdempotencyKeys,
  authSessions,
  authUsers,
  authVerifications,
  feedbackAudits,
  feedbackSubmissions,
  historyConversations,
  historyTurns,
  knowledgeActivePointer,
  knowledgeClaims,
  knowledgeContentItems,
  knowledgeCreators,
  knowledgeEvidenceRelations,
  knowledgeEmbeddings,
  knowledgeReviews,
  knowledgeReviewTargets,
  knowledgeSegments,
  knowledgeSnapshotFingerprints,
  knowledgeSnapshotRecords,
  knowledgeSnapshots,
  knowledgeSources,
} from './schema';

describe('knowledge database schema', () => {
  it('exposes the approved knowledge tables with stable names', () => {
    expect([
      knowledgeSources,
      knowledgeCreators,
      knowledgeContentItems,
      knowledgeClaims,
      knowledgeEvidenceRelations,
      knowledgeReviews,
      knowledgeReviewTargets,
      knowledgeSnapshots,
      knowledgeSnapshotRecords,
      knowledgeSnapshotFingerprints,
      knowledgeActivePointer,
      knowledgeSegments,
      knowledgeEmbeddings,
    ].map(getTableName)).toEqual([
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
    ]);
  });

  it('pins the approved 1536-dimensional embedding contract', () => {
    expect(knowledgeEmbeddings.embedding.getSQLType()).toBe('vector(1536)');
    expect(knowledgeEmbeddings.provider.notNull).toBe(true);
    expect(knowledgeEmbeddings.embeddingFingerprint.notNull).toBe(true);
  });

  it('declares stable id columns as primary keys for foreign-key targets', () => {
    expect(knowledgeSources.id.primary).toBe(true);
    expect(knowledgeCreators.id.primary).toBe(true);
    expect(knowledgeContentItems.id.primary).toBe(true);
    expect(knowledgeClaims.id.primary).toBe(true);
    expect(knowledgeSegments.id.primary).toBe(true);
  });

  it('exposes Better Auth and allowlist tables with stable names', () => {
    expect([
      authUsers,
      authSessions,
      authAccounts,
      authVerifications,
      authAllowlist,
    ].map(getTableName)).toEqual([
      'user',
      'session',
      'account',
      'verification',
      'auth_allowlist',
    ]);
  });

  it('pins the Better Auth core columns and project allowlist contract', () => {
    expect(authUsers.id.primary).toBe(true);
    expect(authUsers.email.notNull).toBe(true);
    expect(authSessions.token.notNull).toBe(true);
    expect(authSessions.userId.notNull).toBe(true);
    expect(authAccounts.providerId.notNull).toBe(true);
    expect(authAccounts.accountId.notNull).toBe(true);
    expect(authVerifications.expiresAt.notNull).toBe(true);
    expect(authAllowlist.normalizedIdentifier.notNull).toBe(true);
    expect(authAllowlist.status.notNull).toBe(true);
  });

  it('exposes persistent quota tables and required columns', () => {
    expect([
      authQuotaBuckets,
      authQuotaIdempotencyKeys,
    ].map(getTableName)).toEqual([
      'auth_quota_buckets',
      'auth_quota_idempotency_keys',
    ]);
    expect(authQuotaBuckets.bucketId.primary).toBe(true);
    expect(authQuotaBuckets.identity.notNull).toBe(true);
    expect(authQuotaBuckets.quotaLimit.notNull).toBe(true);
    expect(authQuotaBuckets.used.notNull).toBe(true);
    expect(authQuotaBuckets.resetAt.notNull).toBe(true);
    expect(authQuotaIdempotencyKeys.bucketId.notNull).toBe(true);
    expect(authQuotaIdempotencyKeys.idempotencyKey.notNull).toBe(true);
  });

  it('exposes account history tables and required columns', () => {
    expect([historyConversations, historyTurns].map(getTableName)).toEqual([
      'history_conversations',
      'history_turns',
    ]);
    expect(historyConversations.conversationId.primary).toBe(true);
    expect(historyConversations.accountId.notNull).toBe(true);
    expect(historyConversations.title.notNull).toBe(true);
    expect(historyConversations.status.notNull).toBe(true);
    expect(historyTurns.conversationId.notNull).toBe(true);
    expect(historyTurns.turnId.notNull).toBe(true);
    expect(historyTurns.ordinal.notNull).toBe(true);
    expect(historyTurns.citations.notNull).toBe(true);
  });

  it('exposes persistent feedback and audit tables with required columns', () => {
    expect([feedbackSubmissions, feedbackAudits].map(getTableName)).toEqual([
      'feedback_submissions',
      'feedback_audits',
    ]);
    expect(feedbackSubmissions.feedbackId.primary).toBe(true);
    expect(feedbackSubmissions.accountId.notNull).toBe(true);
    expect(feedbackSubmissions.vote.notNull).toBe(true);
    expect(feedbackSubmissions.sources.notNull).toBe(true);
    expect(feedbackAudits.auditId.primary).toBe(true);
    expect(feedbackAudits.feedbackId.notNull).toBe(true);
    expect(feedbackAudits.action.notNull).toBe(true);
  });
});
