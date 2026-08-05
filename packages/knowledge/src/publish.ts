import {
  mkdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import {
  activeSnapshotPointerSchema,
  knowledgeSnapshotSchema,
} from '@wild-force/contracts/knowledge';
import type {
  CandidateBundle,
  KnowledgeSnapshot,
  PublicationValidationSummary,
} from '@wild-force/contracts/knowledge';
import { computeSnapshotFingerprint, stableJson } from './fingerprint.ts';
import { KnowledgeLoadError, loadActiveSnapshot } from './load.ts';
import {
  validatePublicationBundle,
  type KnowledgeValidationError,
} from './validate.ts';

const zeroFingerprint = `sha256:${'0'.repeat(64)}`;

export type KnowledgePublishErrorCode =
  | 'KNOWLEDGE_PUBLICATION_INVALID'
  | 'KNOWLEDGE_PUBLICATION_BUSY'
  | 'KNOWLEDGE_VERSION_EXISTS'
  | 'KNOWLEDGE_SNAPSHOT_WRITE_INVALID';

export class KnowledgePublishError extends Error {
  readonly code: KnowledgePublishErrorCode;
  readonly validationErrors: KnowledgeValidationError[];

  constructor(
    code: KnowledgePublishErrorCode,
    message: string,
    options?: ErrorOptions & { validationErrors?: KnowledgeValidationError[] },
  ) {
    super(message, options);
    this.name = 'KnowledgePublishError';
    this.code = code;
    this.validationErrors = options?.validationErrors ?? [];
  }
}

export type PublishSnapshotInput = {
  bundle: CandidateBundle;
  publishedRoot: string;
  version: string;
  createdAt: string;
};

async function pathExists(targetPath: string) {
  try {
    await stat(targetPath);
    return true;
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      (error as NodeJS.ErrnoException).code === 'ENOENT'
    ) {
      return false;
    }
    throw error;
  }
}

async function previousVersion(publishedRoot: string): Promise<string | null> {
  try {
    return (await loadActiveSnapshot(publishedRoot)).manifest.version;
  } catch (error) {
    if (
      error instanceof KnowledgeLoadError &&
      error.code === 'KNOWLEDGE_NOT_PUBLISHED'
    ) {
      return null;
    }
    throw error;
  }
}

function publishedProjection(bundle: CandidateBundle) {
  const creators = bundle.creators.filter(
    ({ admissionState }) =>
      admissionState === 'admitted' || admissionState === 'restricted',
  );
  const sources = bundle.sources.filter(
    ({ reviewState }) => reviewState === 'admitted',
  );
  const contentItems = bundle.contentItems.filter(
    ({ reviewState }) => reviewState === 'published',
  );
  const claims = bundle.claims.filter(
    ({ publicationState }) => publicationState === 'published',
  );
  const publishedClaimIds = new Set(claims.map(({ id }) => id));
  const evidenceRelations = bundle.evidenceRelations.filter(({ claimId }) =>
    publishedClaimIds.has(claimId),
  );
  const actionDemos = bundle.actionDemos.filter(
    ({ publicationState }) => publicationState === 'published',
  );
  const publishedRecordIds = new Set(
    [
      ...creators,
      ...sources,
      ...contentItems,
      ...claims,
      ...evidenceRelations,
      ...actionDemos,
    ].map(({ id }) => id),
  );
  const mixedScopeReview = bundle.reviews.find((review) => {
    const includesPublished = review.affectedIds.some((id) =>
      publishedRecordIds.has(id),
    );
    const includesUnpublished = review.affectedIds.some(
      (id) => !publishedRecordIds.has(id),
    );
    return includesPublished && includesUnpublished;
  });
  if (mixedScopeReview) {
    throw new KnowledgePublishError(
      'KNOWLEDGE_PUBLICATION_INVALID',
      `Review ${mixedScopeReview.id} mixes published and unpublished records.`,
    );
  }
  const reviews = bundle.reviews.filter((review) =>
    review.affectedIds.every((id) => publishedRecordIds.has(id)),
  );

  return {
    schemaVersion: bundle.schemaVersion,
    creators,
    sources,
    contentItems,
    claims,
    evidenceRelations,
    actionDemos,
    reviews,
  };
}

function buildSnapshot(
  bundle: CandidateBundle,
  version: string,
  createdAt: string,
  priorVersion: string | null,
  validationSummary: PublicationValidationSummary,
): KnowledgeSnapshot {
  const published = publishedProjection(bundle);
  const recordIds = {
    creators: published.creators.map(({ id }) => id),
    sources: published.sources.map(({ id }) => id),
    contentItems: published.contentItems.map(({ id }) => id),
    claims: published.claims.map(({ id }) => id),
    evidenceRelations: published.evidenceRelations.map(({ id }) => id),
    actionDemos: published.actionDemos.map(({ id }) => id),
    reviews: published.reviews.map(({ id }) => id),
  };
  const contentFingerprints = Object.fromEntries(
    [...published.sources, ...published.contentItems].map((record) => [
      record.id,
      record.contentFingerprint,
    ]),
  );
  const draft = knowledgeSnapshotSchema.parse({
    ...published,
    manifest: {
      version,
      createdAt,
      schemaVersion: bundle.schemaVersion,
      previousVersion: priorVersion,
      recordIds,
      contentFingerprints,
      validationSummary,
      snapshotFingerprint: zeroFingerprint,
    },
  });

  return knowledgeSnapshotSchema.parse({
    ...draft,
    manifest: {
      ...draft.manifest,
      snapshotFingerprint: computeSnapshotFingerprint(draft),
    },
  });
}

export async function publishSnapshot({
  bundle,
  publishedRoot,
  version,
  createdAt,
}: PublishSnapshotInput): Promise<KnowledgeSnapshot> {
  const validation = validatePublicationBundle(bundle);
  if (validation.errors.length > 0) {
    throw new KnowledgePublishError(
      'KNOWLEDGE_PUBLICATION_INVALID',
      'Candidate knowledge bundle does not satisfy publication gates.',
      { validationErrors: validation.errors },
    );
  }
  activeSnapshotPointerSchema.parse({ version });

  await mkdir(publishedRoot, { recursive: true });
  const invocationId = `${process.pid}-${randomUUID()}`;
  const versionRoot = path.join(publishedRoot, version);
  const temporaryVersionRoot = path.join(
    publishedRoot,
    `${version}.tmp-${invocationId}`,
  );
  const activePath = path.join(publishedRoot, 'active.json');
  const temporaryActivePath = path.join(
    publishedRoot,
    `active.tmp-${invocationId}.json`,
  );
  const lockRoot = path.join(publishedRoot, '.publish-lock');
  let ownsLock = false;

  try {
    try {
      await mkdir(lockRoot);
      ownsLock = true;
    } catch (error) {
      if (await pathExists(lockRoot)) {
        throw new KnowledgePublishError(
          'KNOWLEDGE_PUBLICATION_BUSY',
          'Another knowledge publication owns the local publication lock.',
          { cause: error },
        );
      }
      throw error;
    }

    const priorVersion = await previousVersion(publishedRoot);
    const snapshot = buildSnapshot(
      bundle,
      version,
      createdAt,
      priorVersion,
      validation.summary,
    );
    if (await pathExists(versionRoot)) {
      throw new KnowledgePublishError(
        'KNOWLEDGE_VERSION_EXISTS',
        `Knowledge snapshot ${version} already exists and is immutable.`,
      );
    }
    await mkdir(temporaryVersionRoot);
    const snapshotPath = path.join(temporaryVersionRoot, 'snapshot.json');
    await writeFile(snapshotPath, `${stableJson(snapshot)}\n`, 'utf8');
    const parsed = knowledgeSnapshotSchema.parse(
      JSON.parse(await readFile(snapshotPath, 'utf8')) as unknown,
    );
    if (
      parsed.manifest.snapshotFingerprint !==
      computeSnapshotFingerprint(parsed)
    ) {
      throw new KnowledgePublishError(
        'KNOWLEDGE_SNAPSHOT_WRITE_INVALID',
        'Written knowledge snapshot fingerprint does not match its content.',
      );
    }

    try {
      await rename(temporaryVersionRoot, versionRoot);
    } catch (error) {
      if (await pathExists(versionRoot)) {
        throw new KnowledgePublishError(
          'KNOWLEDGE_VERSION_EXISTS',
          `Knowledge snapshot ${version} already exists and is immutable.`,
          { cause: error },
        );
      }
      throw error;
    }
    await writeFile(
      temporaryActivePath,
      `${stableJson({ version: parsed.manifest.version })}\n`,
      'utf8',
    );
    await rename(temporaryActivePath, activePath);
    return parsed;
  } finally {
    await Promise.all([
      rm(temporaryVersionRoot, { recursive: true, force: true }),
      rm(temporaryActivePath, { force: true }),
    ]);
    if (ownsLock) {
      await rm(lockRoot, { recursive: true, force: true });
    }
  }
}
