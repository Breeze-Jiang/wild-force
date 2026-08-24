import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..', '..');
const candidateRoot = path.join(root, 'content', 'knowledge', 'candidates');

async function candidateFingerprint() {
  const files = (await readdir(candidateRoot)).sort();
  const hash = createHash('sha256');
  for (const file of files) hash.update(await readFile(path.join(candidateRoot, file)));
  return hash.digest('hex');
}

function run(...args: string[]) {
  return spawnSync(process.execPath, ['scripts/knowledge-update-plan.mjs', ...args], {
    cwd: root, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' },
  });
}

describe('knowledge update plan', () => {
  it('reports review work without changing candidate files', async () => {
    const before = await candidateFingerprint();
    const result = run('--as-of', '2026-08-06');
    const after = await candidateFingerprint();
    expect(result.status).toBe(0);
    expect(after).toBe(before);
    const output = JSON.parse(result.stdout) as {
      status: string;
      policy: { automaticPublication: boolean };
      summary: { pendingClaimCount: number; reviewedUnpublishedClaimCount: number };
      missingTopics: string[];
    };
    expect(output.status).toBe('review-required');
    expect(output.policy.automaticPublication).toBe(false);
    expect(output.summary.pendingClaimCount).toBe(0);
    expect(output.summary.reviewedUnpublishedClaimCount).toBe(0);
    expect(output.missingTopics).not.toContain('exercise-learning');
  });

  it('rejects unknown flags and invalid dates with usage/operational failure', () => {
    expect(run('--unknown').status).toBe(2);
    expect(run('--as-of', '2026-02-30').status).toBe(1);
  });
});
