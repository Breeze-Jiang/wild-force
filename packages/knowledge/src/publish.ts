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
  validateAuthorityCoreBundle,
  validatePublicationBundle,
  type KnowledgeValidationError,
} from './validate.ts';
import {
  projectBundleForProfile,
  type PublicationProfile,
} from './publication-profile.ts';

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
  profile?: PublicationProfile;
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

function buildSnapshot(
  bundle: CandidateBundle,
  version: string,
  createdAt: string,
  priorVersion: string | null,
  validationSummary: PublicationValidationSummary,
  profile: PublicationProfile,
): KnowledgeSnapshot {
  let published;
  try {
    published = projectBundleForProfile(bundle, profile);
  } catch (error) {
    throw new KnowledgePublishError(
      'KNOWLEDGE_PUBLICATION_INVALID',
      error instanceof Error ? error.message : 'Publication projection failed.',
      { cause: error },
    );
  }
  const recordIds = {
    creators: published.creators.map(({ id }) => id),
    sources: published.sources.map(({ id }) => id),
    contentItems: published.contentItems.map(({ id }) => id),
    claims: published.claims.map(({ id }) => id),
    evidenceRelations: published.evidenceRelations.map(({ id }) => id),
    actionDemos: published.actionDemos.map(({ id }) => id),
    creatorSupplements: (published.creatorSupplements ?? []).map(({ id }) => id),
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
      publicationProfile: profile,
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
  profile = 'full',
}: PublishSnapshotInput): Promise<KnowledgeSnapshot> {
  const validation =
    profile === 'authority-core'
      ? validateAuthorityCoreBundle(bundle)
      : validatePublicationBundle(bundle);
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
  let versionRootCreated = false;
  let activePointerCommitted = false;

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
      profile,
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
      versionRootCreated = true;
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
    activePointerCommitted = true;
    return parsed;
  } finally {
    const cleanupTasks = [
      rm(temporaryVersionRoot, { recursive: true, force: true }),
      rm(temporaryActivePath, { force: true }),
    ];
    if (versionRootCreated && !activePointerCommitted) {
      cleanupTasks.push(rm(versionRoot, { recursive: true, force: true }));
    }
    await Promise.all(cleanupTasks);
    if (ownsLock) {
      await rm(lockRoot, { recursive: true, force: true });
    }
  }
}
