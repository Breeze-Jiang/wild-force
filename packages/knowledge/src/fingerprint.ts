import { createHash } from 'node:crypto';
import type { KnowledgeSnapshot } from '@wild-force/contracts/knowledge';

const zeroFingerprint = `sha256:${'0'.repeat(64)}`;

function canonicalize(value: unknown, ancestors: Set<object>): unknown {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean'
  ) {
    return value;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new TypeError('Stable JSON accepts only finite numbers.');
    }
    return value;
  }
  if (typeof value !== 'object') {
    throw new TypeError('Stable JSON accepts only JSON-compatible values.');
  }
  if (ancestors.has(value)) {
    throw new TypeError('Stable JSON cannot serialize circular values.');
  }

  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      return value.map((item) => canonicalize(item, ancestors));
    }
    const prototype = Object.getPrototypeOf(value) as unknown;
    if (prototype !== Object.prototype && prototype !== null) {
      throw new TypeError('Stable JSON accepts only plain objects.');
    }

    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [
          key,
          canonicalize((value as Record<string, unknown>)[key], ancestors),
        ]),
    );
  } finally {
    ancestors.delete(value);
  }
}

export function stableJson(value: unknown): string {
  return JSON.stringify(canonicalize(value, new Set<object>()));
}

export function sha256(value: unknown): string {
  return `sha256:${createHash('sha256').update(stableJson(value), 'utf8').digest('hex')}`;
}

export function computeSnapshotFingerprint(snapshot: KnowledgeSnapshot): string {
  return sha256({
    ...snapshot,
    manifest: {
      ...snapshot.manifest,
      snapshotFingerprint: zeroFingerprint,
    },
  });
}
