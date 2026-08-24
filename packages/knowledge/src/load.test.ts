import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { knowledgeSnapshotSchema } from '@wild-force/contracts/knowledge';
import { afterEach, describe, expect, it } from 'vitest';
import { computeSnapshotFingerprint } from './fingerprint';
import {
  KnowledgeLoadError,
  loadActiveSnapshot,
  readCandidateBundle,
  readReviewRecords,
} from './load';
import { findRepositoryRoot, resolveKnowledgePaths } from './paths';

const timestamp = '2026-08-06T00:00:00.000+00:00';
const zeroFingerprint = `sha256:${'0'.repeat(64)}`;
const temporaryRoots: string[] = [];

async function temporaryRoot() {
  const root = await mkdtemp(path.join(tmpdir(), 'wild-force-knowledge-'));
  temporaryRoots.push(root);
  return root;
}

const emptySnapshotDraft = knowledgeSnapshotSchema.parse({
  schemaVersion: '1',
  creators: [],
  sources: [],
  contentItems: [],
  claims: [],
  evidenceRelations: [],
  actionDemos: [],
  reviews: [],
  manifest: {
    version: '2026-08-06.1',
    createdAt: timestamp,
    schemaVersion: '1',
    publicationProfile: 'full',
    previousVersion: null,
    recordIds: {
      creators: [],
      sources: [],
      contentItems: [],
      claims: [],
      evidenceRelations: [],
      actionDemos: [],
      reviews: [],
    },
    contentFingerprints: {},
    validationSummary: {
      authoritativeSourceCount: 0,
      creatorCandidateCounts: {},
      creatorPublishedCounts: {},
      coveredTopicCount: 0,
      coveredMovementCount: 0,
    },
    snapshotFingerprint: zeroFingerprint,
  },
});
const emptySnapshot = knowledgeSnapshotSchema.parse({
  ...emptySnapshotDraft,
  manifest: {
    ...emptySnapshotDraft.manifest,
    snapshotFingerprint: computeSnapshotFingerprint(emptySnapshotDraft),
  },
});

afterEach(async () => {
  await Promise.all(
    temporaryRoots.splice(0).map((root) =>
      rm(root, {
        recursive: true,
        force: true,
      }),
    ),
  );
});

describe('resolveKnowledgePaths', () => {
  it('keeps every content path below the supplied repository root', () => {
    const paths = resolveKnowledgePaths('C:/repo');
    expect(paths).toEqual({
      knowledgeRoot: path.resolve('C:/repo/content/knowledge'),
      candidatesRoot: path.resolve('C:/repo/content/knowledge/candidates'),
      reviewsRoot: path.resolve('C:/repo/content/knowledge/reviews'),
      publishedRoot: path.resolve('C:/repo/content/knowledge/published'),
      sourceNotesRoot: path.resolve('C:/repo/content/knowledge/source-notes'),
    });
  });

  it('finds the workspace root when the application starts inside apps/web', async () => {
    const repositoryRoot = await temporaryRoot();
    const applicationRoot = path.join(repositoryRoot, 'apps', 'web');
    await mkdir(applicationRoot, { recursive: true });
    await writeFile(
      path.join(repositoryRoot, 'pnpm-workspace.yaml'),
      "packages:\n  - 'apps/*'\n",
      'utf8',
    );

    expect(findRepositoryRoot(applicationRoot)).toBe(repositoryRoot);
  });
});

describe('strict knowledge loading', () => {
  it('reports an absent active pointer as not published', async () => {
    const publishedRoot = await temporaryRoot();

    await expect(loadActiveSnapshot(publishedRoot)).rejects.toMatchObject({
      name: 'KnowledgeLoadError',
      code: 'KNOWLEDGE_NOT_PUBLISHED',
    });
  });

  it.each([
    ['{', 'KNOWLEDGE_SNAPSHOT_INVALID'],
    [JSON.stringify({ version: '2026-08-06.1', extra: true }), 'KNOWLEDGE_SNAPSHOT_INVALID'],
    [JSON.stringify({ version: '../outside' }), 'KNOWLEDGE_SNAPSHOT_INVALID'],
  ])('rejects an invalid active pointer: %s', async (body, code) => {
    const publishedRoot = await temporaryRoot();
    await writeFile(path.join(publishedRoot, 'active.json'), body, 'utf8');

    await expect(loadActiveSnapshot(publishedRoot)).rejects.toMatchObject({
      name: 'KnowledgeLoadError',
      code,
    });
  });

  it('rejects a snapshot whose manifest version differs from the pointer', async () => {
    const publishedRoot = await temporaryRoot();
    const versionRoot = path.join(publishedRoot, '2026-08-06.2');
    await mkdir(versionRoot, { recursive: true });
    await writeFile(
      path.join(publishedRoot, 'active.json'),
      JSON.stringify({ version: '2026-08-06.2' }),
      'utf8',
    );
    await writeFile(
      path.join(versionRoot, 'snapshot.json'),
      JSON.stringify(emptySnapshot),
      'utf8',
    );

    await expect(loadActiveSnapshot(publishedRoot)).rejects.toMatchObject({
      code: 'KNOWLEDGE_SNAPSHOT_INVALID',
    });
  });

  it('rejects a valid pointer whose snapshot file is missing', async () => {
    const publishedRoot = await temporaryRoot();
    await writeFile(
      path.join(publishedRoot, 'active.json'),
      JSON.stringify({ version: '2026-08-06.1' }),
      'utf8',
    );

    await expect(loadActiveSnapshot(publishedRoot)).rejects.toMatchObject({
      code: 'KNOWLEDGE_SNAPSHOT_INVALID',
    });
  });

  it('loads only the strictly parsed active snapshot', async () => {
    const publishedRoot = await temporaryRoot();
    const versionRoot = path.join(publishedRoot, '2026-08-06.1');
    await mkdir(versionRoot, { recursive: true });
    await writeFile(
      path.join(publishedRoot, 'active.json'),
      JSON.stringify({ version: '2026-08-06.1' }),
      'utf8',
    );
    await writeFile(
      path.join(versionRoot, 'snapshot.json'),
      JSON.stringify(emptySnapshot),
      'utf8',
    );

    await expect(loadActiveSnapshot(publishedRoot)).resolves.toEqual(
      emptySnapshot,
    );
  });

  it('rejects a schema-valid snapshot whose content fingerprint was not recomputed', async () => {
    const publishedRoot = await temporaryRoot();
    const versionRoot = path.join(publishedRoot, '2026-08-06.1');
    await mkdir(versionRoot, { recursive: true });
    await writeFile(
      path.join(publishedRoot, 'active.json'),
      JSON.stringify({ version: '2026-08-06.1' }),
      'utf8',
    );
    await writeFile(
      path.join(versionRoot, 'snapshot.json'),
      JSON.stringify({
        ...emptySnapshot,
        manifest: {
          ...emptySnapshot.manifest,
          createdAt: '2026-08-06T01:00:00.000+00:00',
        },
      }),
      'utf8',
    );

    await expect(loadActiveSnapshot(publishedRoot)).rejects.toMatchObject({
      code: 'KNOWLEDGE_SNAPSHOT_INVALID',
    });
  });

  it('rejects a schema-valid snapshot whose validation summary was tampered with', async () => {
    const publishedRoot = await temporaryRoot();
    const versionRoot = path.join(publishedRoot, '2026-08-06.1');
    await mkdir(versionRoot, { recursive: true });
    await writeFile(
      path.join(publishedRoot, 'active.json'),
      JSON.stringify({ version: '2026-08-06.1' }),
      'utf8',
    );
    await writeFile(
      path.join(versionRoot, 'snapshot.json'),
      JSON.stringify({
        ...emptySnapshot,
        manifest: {
          ...emptySnapshot.manifest,
          validationSummary: {
            ...emptySnapshot.manifest.validationSummary,
            authoritativeSourceCount: 1,
          },
        },
      }),
      'utf8',
    );

    await expect(loadActiveSnapshot(publishedRoot)).rejects.toMatchObject({
      code: 'KNOWLEDGE_SNAPSHOT_INVALID',
    });
  });

  it('strictly parses candidate bundles and append-only review lines', async () => {
    const root = await temporaryRoot();
    const candidatePath = path.join(root, 'candidate.json');
    const reviewPath = path.join(root, 'reviews.jsonl');
    const emptyBundle = {
      schemaVersion: '1',
      creators: [],
      sources: [],
      contentItems: [],
      claims: [],
      evidenceRelations: [],
      actionDemos: [],
      reviews: [],
    } as const;
    const review = {
      id: 'review-source-001',
      actor: 'product-owner',
      action: 'approve',
      occurredAt: timestamp,
      reason: 'Original source checked.',
      affectedIds: ['source-example-001'],
    } as const;
    await writeFile(candidatePath, JSON.stringify(emptyBundle), 'utf8');
    await writeFile(reviewPath, `\r\n${JSON.stringify(review)}\r\n\r\n`, 'utf8');

    await expect(readCandidateBundle(candidatePath)).resolves.toEqual(
      emptyBundle,
    );
    await expect(readReviewRecords(reviewPath)).resolves.toEqual([review]);

    await writeFile(
      candidatePath,
      JSON.stringify({ ...emptyBundle, unknown: true }),
      'utf8',
    );
    await expect(readCandidateBundle(candidatePath)).rejects.toBeInstanceOf(
      KnowledgeLoadError,
    );

    await writeFile(
      reviewPath,
      `${JSON.stringify(review)}\n{\n`,
      'utf8',
    );
    await expect(readReviewRecords(reviewPath)).rejects.toMatchObject({
      code: 'KNOWLEDGE_REVIEW_INVALID',
    });
  });
});
