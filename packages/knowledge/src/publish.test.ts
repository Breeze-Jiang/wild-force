import { mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildCompleteFixture } from '../../../tests/fixtures/knowledge/build-fixture';
import {
  computeSnapshotFingerprint,
  stableJson,
  sha256,
} from './fingerprint';
import { loadActiveSnapshot } from './load';
import { publishSnapshot } from './publish';
import { validatePublishedSnapshot } from './validate';

const createdAt = '2026-08-06T00:00:00.000+00:00';
const temporaryRoots: string[] = [];

async function temporaryPublishedRoot() {
  const root = await mkdtemp(path.join(tmpdir(), 'wild-force-publish-'));
  temporaryRoots.push(root);
  return path.join(root, 'published');
}

afterEach(async () => {
  await Promise.all(
    temporaryRoots.splice(0).map((root) =>
      rm(root, { recursive: true, force: true }),
    ),
  );
});

describe('stable knowledge fingerprints', () => {
  it('canonicalizes object keys recursively without reordering arrays', () => {
    const left = { z: 1, a: { y: 2, x: 3 }, list: [{ b: 2, a: 1 }, 4] };
    const right = { list: [{ a: 1, b: 2 }, 4], a: { x: 3, y: 2 }, z: 1 };

    expect(stableJson(left)).toBe(stableJson(right));
    expect(sha256(left)).toBe(sha256(right));
    expect(sha256(left)).toMatch(/^sha256:[a-f0-9]{64}$/);
  });
});

describe('immutable knowledge publication', () => {
  it('publishes an authority-core snapshot without creator supplements', async () => {
    const publishedRoot = await temporaryPublishedRoot();
    const snapshot = await publishSnapshot({
      bundle: buildCompleteFixture(),
      publishedRoot,
      version: '2026-08-07.1',
      createdAt,
      profile: 'authority-core',
    });

    expect(snapshot.manifest.publicationProfile).toBe('authority-core');
    expect(snapshot.creators).toEqual([]);
    expect(snapshot.actionDemos).toEqual([]);
    expect(
      snapshot.contentItems.every(({ origin }) => origin.kind === 'source'),
    ).toBe(true);
    expect(snapshot.manifest.validationSummary.creatorCandidateCounts).toEqual({});
    expect(snapshot.manifest.validationSummary.coveredMovementCount).toBe(0);
    expect(validatePublishedSnapshot(snapshot).errors).toEqual([]);
  });

  it('publishes a strictly readable snapshot and atomically activates it', async () => {
    const publishedRoot = await temporaryPublishedRoot();
    const snapshot = await publishSnapshot({
      bundle: buildCompleteFixture(),
      publishedRoot,
      version: '2026-08-06.1',
      createdAt,
    });

    expect(snapshot.manifest.previousVersion).toBeNull();
    expect(snapshot.manifest.validationSummary).toEqual({
      authoritativeSourceCount: 25,
      creatorCandidateCounts: {
        'creator-douyin-kaishengwang': 20,
        'creator-douyin-tanchengyi': 20,
      },
      creatorPublishedCounts: {
        'creator-douyin-kaishengwang': 10,
        'creator-douyin-tanchengyi': 10,
      },
      coveredTopicCount: 13,
      coveredMovementCount: 7,
    });
    expect(snapshot.manifest.snapshotFingerprint).toBe(
      computeSnapshotFingerprint(snapshot),
    );
    expect(snapshot.contentItems.every(({ reviewState }) => reviewState === 'published')).toBe(
      true,
    );
    expect(snapshot.contentItems).toHaveLength(45);
    await expect(loadActiveSnapshot(publishedRoot)).resolves.toEqual(snapshot);
    await expect(
      readFile(path.join(publishedRoot, 'active.json'), 'utf8'),
    ).resolves.toBe(`${stableJson({ version: '2026-08-06.1' })}\n`);
  });

  it('keeps an existing version immutable when the same version is retried', async () => {
    const publishedRoot = await temporaryPublishedRoot();
    await publishSnapshot({
      bundle: buildCompleteFixture(),
      publishedRoot,
      version: '2026-08-06.1',
      createdAt,
    });
    const activePath = path.join(publishedRoot, 'active.json');
    const snapshotPath = path.join(
      publishedRoot,
      '2026-08-06.1',
      'snapshot.json',
    );
    const [activeBefore, snapshotBefore] = await Promise.all([
      readFile(activePath),
      readFile(snapshotPath),
    ]);

    await expect(
      publishSnapshot({
        bundle: buildCompleteFixture(),
        publishedRoot,
        version: '2026-08-06.1',
        createdAt,
      }),
    ).rejects.toThrow();
    const [activeAfter, snapshotAfter] = await Promise.all([
      readFile(activePath),
      readFile(snapshotPath),
    ]);
    expect(activeAfter).toEqual(activeBefore);
    expect(snapshotAfter).toEqual(snapshotBefore);
  });

  it('preserves the active snapshot and removes temporary paths after failure', async () => {
    const publishedRoot = await temporaryPublishedRoot();
    await publishSnapshot({
      bundle: buildCompleteFixture(),
      publishedRoot,
      version: '2026-08-06.1',
      createdAt,
    });
    const activePath = path.join(publishedRoot, 'active.json');
    const oldSnapshotPath = path.join(
      publishedRoot,
      '2026-08-06.1',
      'snapshot.json',
    );
    const [activeBefore, snapshotBefore] = await Promise.all([
      readFile(activePath),
      readFile(oldSnapshotPath),
    ]);
    const invalidBundle = buildCompleteFixture();
    invalidBundle.sources.pop();

    await expect(
      publishSnapshot({
        bundle: invalidBundle,
        publishedRoot,
        version: '2026-08-06.2',
        createdAt,
      }),
    ).rejects.toThrow();
    const [activeAfter, snapshotAfter, entries] = await Promise.all([
      readFile(activePath),
      readFile(oldSnapshotPath),
      readdir(publishedRoot),
    ]);
    expect(activeAfter).toEqual(activeBefore);
    expect(snapshotAfter).toEqual(snapshotBefore);
    expect(entries).toEqual(['2026-08-06.1', 'active.json']);
  });

  it('does not remove a publication lock owned by another invocation', async () => {
    const publishedRoot = await temporaryPublishedRoot();
    await mkdir(path.join(publishedRoot, '.publish-lock'), { recursive: true });

    await expect(
      publishSnapshot({
        bundle: buildCompleteFixture(),
        publishedRoot,
        version: '2026-08-06.1',
        createdAt,
      }),
    ).rejects.toMatchObject({ code: 'KNOWLEDGE_PUBLICATION_BUSY' });
    await expect(
      readdir(path.join(publishedRoot, '.publish-lock')),
    ).resolves.toEqual([]);
  });

  it('rejects a review that mixes published and unpublished record details', async () => {
    const publishedRoot = await temporaryPublishedRoot();
    const bundle = buildCompleteFixture();
    const candidateWork = bundle.contentItems.find(
      ({ reviewState }) => reviewState === 'candidate',
    )!;
    bundle.reviews[0]!.affectedIds.push(candidateWork.id);

    await expect(
      publishSnapshot({
        bundle,
        publishedRoot,
        version: '2026-08-06.1',
        createdAt,
      }),
    ).rejects.toMatchObject({ code: 'KNOWLEDGE_PUBLICATION_INVALID' });
    await expect(readdir(publishedRoot)).resolves.toEqual([]);
  });

  it('links a new immutable snapshot to the previously active version', async () => {
    const publishedRoot = await temporaryPublishedRoot();
    const first = await publishSnapshot({
      bundle: buildCompleteFixture(),
      publishedRoot,
      version: '2026-08-06.1',
      createdAt,
    });
    const firstBytes = await readFile(
      path.join(publishedRoot, '2026-08-06.1', 'snapshot.json'),
    );
    const second = await publishSnapshot({
      bundle: buildCompleteFixture(),
      publishedRoot,
      version: '2026-08-06.2',
      createdAt: '2026-08-06T01:00:00.000+00:00',
    });

    expect(first.manifest.previousVersion).toBeNull();
    expect(second.manifest.previousVersion).toBe('2026-08-06.1');
    await expect(
      readFile(path.join(publishedRoot, '2026-08-06.1', 'snapshot.json')),
    ).resolves.toEqual(firstBytes);
    await expect(loadActiveSnapshot(publishedRoot)).resolves.toEqual(second);
  });
});
