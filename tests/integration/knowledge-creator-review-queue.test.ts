import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..', '..');
const candidateRoot = path.join(root, 'content', 'knowledge', 'candidates');
const temporaryRoots: string[] = [];

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

async function fingerprint() {
  const hash = createHash('sha256');
  for (const name of (await readdir(candidateRoot)).sort()) hash.update(await readFile(path.join(candidateRoot, name)));
  return hash.digest('hex');
}

function run(...args: string[]) {
  return spawnSync(process.execPath, ['scripts/knowledge-creator-review-queue.mjs', ...args], {
    cwd: root, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' },
  });
}

describe('creator review queue', () => {
  it('lists six works as blocked without mutating candidates', async () => {
    const before = await fingerprint();
    const result = run();
    expect(result.status).toBe(0);
    expect(await fingerprint()).toBe(before);
    const output = JSON.parse(result.stdout) as {
      status: string;
      automaticPublication: boolean;
      summary: { candidateWorkCount: number; eligibleWorkCount: number; blockedWorkCount: number };
      items: Array<{ eligibleForAnswerMedia: boolean; blockers: string[]; originalUrl: string; mapping: { draftStatus: string; suggestedTopics: string[] } }>;
    };
    expect(output).toMatchObject({ status: 'review-required', automaticPublication: false, summary: { candidateWorkCount: 6, eligibleWorkCount: 0, blockedWorkCount: 6 } });
    expect(output.items).toHaveLength(6);
    expect(output.items.every(({ eligibleForAnswerMedia }) => !eligibleForAnswerMedia)).toBe(true);
    expect(output.items.every(({ blockers }) => blockers.includes('work-not-published') && blockers.includes('action-demo-missing'))).toBe(true);
    expect(output.items.every(({ originalUrl }) => originalUrl.startsWith('https://v.douyin.com/'))).toBe(true);
    expect(output.items.every(({ mapping }) => mapping.draftStatus === 'unreviewed' && mapping.suggestedTopics.length > 0)).toBe(true);
  });

  it('rejects unknown arguments', () => expect(run('--publish').status).toBe(2));

  it('surfaces the latest human decision without enabling media', async () => {
    const target = await mkdtemp(path.join(tmpdir(), 'wild-force-creator-queue-'));
    temporaryRoots.push(target);
    await mkdir(path.join(target, 'content', 'knowledge'), { recursive: true });
    await cp(path.join(root, 'content', 'knowledge', 'candidates'), path.join(target, 'content', 'knowledge', 'candidates'), { recursive: true });
    const review = spawnSync(process.execPath, [
      'scripts/knowledge-creator-review.mjs', '--content-id', 'content-douyin-kaishengwang-sanfenzhi-003',
      '--action', 'restrict', '--actor', 'reviewer-li', '--occurred-at', '2026-08-13T14:00:00+08:00',
      '--reason', '仅允许作为术语辅助说明。', '--repository-root', target,
    ], { cwd: root, encoding: 'utf8' });
    expect(review.status).toBe(0);
    const result = run('--repository-root', target);
    expect(result.status).toBe(0);
    const output = JSON.parse(result.stdout) as { items: Array<{ contentId: string; eligibleForAnswerMedia: boolean; blockers: string[]; latestDecision: { action: string } | null }> };
    const item = output.items.find(({ contentId }) => contentId === 'content-douyin-kaishengwang-sanfenzhi-003')!;
    expect(item.latestDecision).toMatchObject({ action: 'restrict' });
    expect(item.eligibleForAnswerMedia).toBe(false);
    expect(item.blockers).not.toContain('latest-decision-restrict');
    expect(item.blockers).toContain('work-not-published');
  });
});
