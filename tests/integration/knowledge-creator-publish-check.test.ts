import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..', '..');

function run(...args: string[]) {
  return spawnSync(process.execPath, ['scripts/knowledge-creator-publish-check.mjs', ...args], {
    cwd: root, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' },
  });
}

describe('creator publish check', () => {
  it('reports blockers and never publishes candidates', () => {
    const result = run();
    expect(result.status).toBe(0);
    const output = JSON.parse(result.stdout) as {
      status: string;
      automaticPublication: boolean;
      candidateMutation: boolean;
      summary: { workCount: number; readyCount: number; blockedCount: number };
      items: Array<{ blockers: string[]; readyForPublication: boolean }>;
    };
    expect(output).toMatchObject({
      status: 'not-ready',
      automaticPublication: false,
      candidateMutation: false,
      summary: { workCount: 6, readyCount: 0, blockedCount: 6 },
    });
    expect(output.items.every(({ readyForPublication, blockers }) => !readyForPublication && blockers.includes('human-decision-missing') && blockers.includes('action-demo-not-created'))).toBe(true);
  });

  it('rejects unknown arguments', () => expect(run('--publish').status).toBe(2));
});
