import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..', '..');
const temporaryRoots: string[] = [];
async function fixtureRoot() {
  const target = await mkdtemp(path.join(tmpdir(), 'wild-force-supplement-')); temporaryRoots.push(target);
  await mkdir(path.join(target, 'content', 'knowledge'), { recursive: true });
  await cp(path.join(root, 'content', 'knowledge', 'candidates'), path.join(target, 'content', 'knowledge', 'candidates'), { recursive: true });
  return target;
}
function run(script: string, args: string[], repositoryRoot: string) {
  return spawnSync(process.execPath, [script, ...args, '--repository-root', repositoryRoot], { cwd: root, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
}
async function writeDraft(target: string, overrides: Record<string, unknown> = {}) {
  const input = path.join(target, 'supplement.json');
  await writeFile(input, `${JSON.stringify({
    id: 'creator-supplement-sanfenzhi-rpe', creatorWorkId: 'content-douyin-kaishengwang-sanfenzhi-003', creatorId: 'creator-douyin-kaishengwang',
    visibleTitle: 'RM、RPE 与组间休息入门', summaryZh: '视频用通俗方式解释训练术语，建议结合阿野的权威资料回答理解。',
    purpose: '作为训练术语的补充讲解，不作为个体训练处方。', topicIds: ['training-intensity', 'rest-intervals'],
    restrictionNotes: ['不用于决定个人训练重量或伤病康复安排'], originalUrl: 'https://v.douyin.com/ybW9IV_H8r0/',
    lastCheckedAt: '2026-08-13T15:00:00+08:00', playbackMode: 'external-original', availability: 'available', publicationState: 'candidate', ...overrides,
  })}\n`, 'utf8');
  return input;
}
afterEach(async () => Promise.all(temporaryRoots.splice(0).map((target) => rm(target, { recursive: true, force: true }))));

describe('creator supplement draft command', () => {
  it('requires a human decision and reviewed topic scope', async () => {
    const target = await fixtureRoot(); const input = await writeDraft(target);
    expect(run('scripts/knowledge-creator-supplement-draft.mjs', ['--input', input], target).status).toBe(1);
    expect(run('scripts/knowledge-creator-review.mjs', ['--content-id', 'content-douyin-kaishengwang-sanfenzhi-003', '--action', 'approve', '--actor', 'reviewer-li', '--occurred-at', '2026-08-13T14:00:00+08:00', '--reason', '完整观看后允许作为训练术语的辅助说明。'], target).status).toBe(0);
    await writeDraft(target, { topicIds: ['protein'] });
    expect(run('scripts/knowledge-creator-supplement-draft.mjs', ['--input', input], target).status).toBe(1);
  });

  it('creates and replays a restricted candidate without publishing', async () => {
    const target = await fixtureRoot(); const input = await writeDraft(target);
    expect(run('scripts/knowledge-creator-review.mjs', ['--content-id', 'content-douyin-kaishengwang-sanfenzhi-003', '--action', 'restrict', '--actor', 'reviewer-li', '--occurred-at', '2026-08-13T14:00:00+08:00', '--reason', '只允许作为术语辅助说明，不能作为训练处方。'], target).status).toBe(0);
    const created = run('scripts/knowledge-creator-supplement-draft.mjs', ['--input', input], target);
    expect(created.status).toBe(0); expect(JSON.parse(created.stdout)).toMatchObject({ status: 'draft-created', publicationChanged: false, answerMediaEnabled: false });
    const stored = JSON.parse(await readFile(path.join(target, 'content', 'knowledge', 'candidates', 'creator-supplement-sanfenzhi-rpe-bundle.json'), 'utf8'));
    expect(stored.creatorSupplements).toHaveLength(1); expect(stored.creatorSupplements[0].publicationState).toBe('candidate');
    expect(JSON.parse(run('scripts/knowledge-creator-supplement-draft.mjs', ['--input', input], target).stdout).status).toBe('draft-already-exists');
    await expect(readFile(path.join(target, 'content', 'knowledge', 'published', 'active.json'), 'utf8')).rejects.toMatchObject({ code: 'ENOENT' });
  });
});
