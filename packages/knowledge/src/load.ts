import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  activeSnapshotPointerSchema,
  candidateBundleSchema,
  knowledgeSnapshotSchema,
  reviewRecordSchema,
} from '@wild-force/contracts/knowledge';
import type {
  CandidateBundle,
  KnowledgeSnapshot,
  ReviewRecord,
} from '@wild-force/contracts/knowledge';
import { computeSnapshotFingerprint } from './fingerprint.ts';

export type KnowledgeLoadErrorCode =
  | 'KNOWLEDGE_NOT_PUBLISHED'
  | 'KNOWLEDGE_SNAPSHOT_INVALID'
  | 'KNOWLEDGE_CANDIDATE_INVALID'
  | 'KNOWLEDGE_REVIEW_INVALID';

export class KnowledgeLoadError extends Error {
  readonly code: KnowledgeLoadErrorCode;

  constructor(
    code: KnowledgeLoadErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'KnowledgeLoadError';
    this.code = code;
  }
}

function isFileNotFound(error: unknown): boolean {
  return (
    error instanceof Error &&
    'code' in error &&
    (error as NodeJS.ErrnoException).code === 'ENOENT'
  );
}

async function readJson(filePath: string): Promise<unknown> {
  const source = await readFile(filePath, 'utf8');
  return JSON.parse(source) as unknown;
}

export async function readCandidateBundle(
  filePath: string,
): Promise<CandidateBundle> {
  try {
    return candidateBundleSchema.parse(await readJson(filePath));
  } catch (error) {
    throw new KnowledgeLoadError(
      'KNOWLEDGE_CANDIDATE_INVALID',
      'Candidate knowledge bundle is missing or invalid.',
      { cause: error },
    );
  }
}

export async function readReviewRecords(
  filePath: string,
): Promise<ReviewRecord[]> {
  try {
    const source = await readFile(filePath, 'utf8');
    return source
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0)
      .map((line) => reviewRecordSchema.parse(JSON.parse(line) as unknown));
  } catch (error) {
    throw new KnowledgeLoadError(
      'KNOWLEDGE_REVIEW_INVALID',
      'Knowledge review records are missing or invalid.',
      { cause: error },
    );
  }
}

export async function loadActiveSnapshot(
  publishedRoot: string,
): Promise<KnowledgeSnapshot> {
  const activePath = path.join(publishedRoot, 'active.json');
  let pointer: { version: string };

  try {
    pointer = activeSnapshotPointerSchema.parse(await readJson(activePath));
  } catch (error) {
    if (isFileNotFound(error)) {
      throw new KnowledgeLoadError(
        'KNOWLEDGE_NOT_PUBLISHED',
        'No active knowledge snapshot has been published.',
        { cause: error },
      );
    }
    throw new KnowledgeLoadError(
      'KNOWLEDGE_SNAPSHOT_INVALID',
      'The active knowledge snapshot pointer is invalid.',
      { cause: error },
    );
  }

  const snapshotPath = path.join(
    publishedRoot,
    pointer.version,
    'snapshot.json',
  );
  try {
    const snapshot = knowledgeSnapshotSchema.parse(
      await readJson(snapshotPath),
    );
    if (snapshot.manifest.version !== pointer.version) {
      throw new Error('Active pointer and snapshot manifest differ.');
    }
    if (
      snapshot.manifest.snapshotFingerprint !==
      computeSnapshotFingerprint(snapshot)
    ) {
      throw new Error('Active snapshot content fingerprint does not match.');
    }
    return snapshot;
  } catch (error) {
    throw new KnowledgeLoadError(
      'KNOWLEDGE_SNAPSHOT_INVALID',
      'The active knowledge snapshot is missing or invalid.',
      { cause: error },
    );
  }
}
