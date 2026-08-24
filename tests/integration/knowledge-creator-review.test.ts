import { cp, mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..', '..');
const temporaryRoots: string[] = [];

async function fixtureRoot() {
  const target = await mkdtemp(path.join(tmpdir(), 'wild-force-creator-review-'));
  temporaryRoots.push(target);
  await mkdir(path.join(target, 'content', 'knowledge'), { recursive: true });
  await cp(path.join(root, 'content', 'knowledge', 'candidates'), path.join(target, 'content', 'knowledge', 'candidates'), { recursive: true });
  return target;
}

function run(repositoryRoot: string, ...args: string[]) {
  return spawnSync(process.execPath, ['scripts/knowledge-creator-review.mjs', ...args, '--repository-root', repositoryRoot], {
    cwd: root, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' },
  });
}

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map((target) => rm(target, { recursive: true, force: true })));
});

describe('creator review decision command', () => {
  it('records one human decision without publishing or changing candidates', async () => {
    const target = await fixtureRoot();
    const candidatePath = path.join(target, 'content', 'knowledge', 'candidates', 'creator-bundle.json');
    const before = await readFile(candidatePath, 'utf8');
    const result = run(target,
      '--content-id', 'content-douyin-kaishengwang-sanfenzhi-003',
      '--action', 'restrict', '--actor', 'reviewer-li',
      '--occurred-at', '2026-08-13T14:00:00+08:00',
      '--reason', '仅允许作为 RM、RPE 和组间休息术语的辅助说明。',
    );
    expect(result.status).toBe(0);
    expect(await readFile(candidatePath, 'utf8')).toBe(before);
    expect(JSON.parse(result.stdout)).toMatchObject({
      status: 'decision-recorded', action: 'restrict', publicationChanged: false, answerMediaEnabled: false,
    });
    const records = (await readFile(path.join(target, 'content', 'knowledge', 'reviews', 'reviews.jsonl'), 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ actor: 'reviewer-li', action: 'restrict', affectedIds: ['content-douyin-kaishengwang-sanfenzhi-003'] });
    expect(run(target,
      '--content-id', 'content-douyin-kaishengwang-sanfenzhi-003', '--action', 'restrict', '--actor', 'reviewer-li',
      '--occurred-at', '2026-08-13T14:00:00+08:00', '--reason', '仅允许作为 RM、RPE 和组间休息术语的辅助说明。',
    ).status).toBe(1);
  });

  it('rejects automated actors and unknown works without writing', async () => {
    const target = await fixtureRoot();
    expect(run(target,
      '--content-id', 'content-douyin-kaishengwang-sanfenzhi-001', '--action', 'approve', '--actor', 'agent',
      '--occurred-at', '2026-08-13T14:00:00+08:00', '--reason', '这是一条长度足够的审核理由。',
    ).status).toBe(1);
    expect(run(target,
      '--content-id', 'missing-work', '--action', 'reject', '--actor', 'reviewer-li',
      '--occurred-at', '2026-08-13T14:00:01+08:00', '--reason', '这是一条长度足够的审核理由。',
    ).status).toBe(1);
  });
});
