import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..', '..');
const temporaryRoots: string[] = [];

async function fixtureRoot() {
  const target = await mkdtemp(path.join(tmpdir(), 'wild-force-action-demo-draft-'));
  temporaryRoots.push(target);
  await mkdir(path.join(target, 'content', 'knowledge'), { recursive: true });
  await cp(path.join(root, 'content', 'knowledge', 'candidates'), path.join(target, 'content', 'knowledge', 'candidates'), { recursive: true });
  return target;
}

function run(script: string, args: string[], repositoryRoot: string) {
  return spawnSync(process.execPath, [script, ...args, '--repository-root', repositoryRoot], { cwd: root, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
}

async function writeDemo(target: string, overrides: Record<string, unknown> = {}) {
  const demo = {
    id: 'action-demo-douyin-kaishengwang-002-bench-press', movementId: 'bench-press',
    creatorWorkId: 'content-douyin-kaishengwang-sanfenzhi-002', creatorId: 'creator-douyin-kaishengwang',
    visibleTitle: '卧推动作学习参考', purpose: '补充观察卧推准备和动作过程，不替代个体指导。', targetArea: '胸肩三头',
    stepSummary: ['确认器械和保护条件', '观察稳定下放与推起过程'],
    verifiedTechniquePoints: ['训练前确认器械稳定并根据能力选择负荷'],
    commonErrors: ['在无法控制动作时继续增加重量'], safetyNotes: ['出现疼痛或明显不适时停止，并向合格专业人员咨询'],
    originalUrl: 'https://v.douyin.com/kpfNcUl69xY/', lastCheckedAt: '2026-08-13T15:00:00+08:00',
    publicationState: 'candidate', playbackMode: 'external-original', availability: 'available', ...overrides,
  };
  const input = path.join(target, 'demo.json');
  await writeFile(input, `${JSON.stringify(demo)}\n`, 'utf8');
  return input;
}

afterEach(async () => Promise.all(temporaryRoots.splice(0).map((target) => rm(target, { recursive: true, force: true }))));

describe('creator action-demo draft command', () => {
  it('requires a latest approve or restrict decision', async () => {
    const target = await fixtureRoot();
    const input = await writeDemo(target);
    const result = run('scripts/knowledge-creator-action-demo-draft.mjs', ['--input', input], target);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('approved or restricted human decision');
  });

  it('creates one candidate draft idempotently without publishing', async () => {
    const target = await fixtureRoot();
    const input = await writeDemo(target);
    const review = run('scripts/knowledge-creator-review.mjs', [
      '--content-id', 'content-douyin-kaishengwang-sanfenzhi-002', '--action', 'restrict', '--actor', 'reviewer-li',
      '--occurred-at', '2026-08-13T14:00:00+08:00', '--reason', '只允许作为卧推动作观察补充，不作为个体训练处方。',
    ], target);
    expect(review.status).toBe(0);
    const created = run('scripts/knowledge-creator-action-demo-draft.mjs', ['--input', input], target);
    expect(created.status).toBe(0);
    expect(JSON.parse(created.stdout)).toMatchObject({ status: 'draft-created', publicationChanged: false, answerMediaEnabled: false });
    const stored = JSON.parse(await readFile(path.join(target, 'content', 'knowledge', 'candidates', 'action-demo-douyin-kaishengwang-002-bench-press-bundle.json'), 'utf8'));
    expect(stored.actionDemos).toHaveLength(1);
    expect(stored.actionDemos[0]).toMatchObject({ publicationState: 'candidate', playbackMode: 'external-original' });
    await expect(readFile(path.join(target, 'content', 'knowledge', 'published', 'active.json'), 'utf8')).rejects.toMatchObject({ code: 'ENOENT' });
    const replay = run('scripts/knowledge-creator-action-demo-draft.mjs', ['--input', input], target);
    expect(replay.status).toBe(0);
    expect(JSON.parse(replay.stdout)).toMatchObject({ status: 'draft-already-exists', publicationChanged: false });
  });

  it('rejects movement scope mismatches and conflicting reuse', async () => {
    const target = await fixtureRoot();
    const input = await writeDemo(target);
    expect(run('scripts/knowledge-creator-review.mjs', [
      '--content-id', 'content-douyin-kaishengwang-sanfenzhi-002', '--action', 'approve', '--actor', 'reviewer-li',
      '--occurred-at', '2026-08-13T14:00:00+08:00', '--reason', '完整观看后仅批准作为卧推动作观察的辅助参考。',
    ], target).status).toBe(0);
    expect(run('scripts/knowledge-creator-action-demo-draft.mjs', ['--input', await writeDemo(target, { movementId: 'squat' })], target).status).toBe(1);
    await writeDemo(target);
    expect(run('scripts/knowledge-creator-action-demo-draft.mjs', ['--input', input], target).status).toBe(0);
    await writeDemo(target, { purpose: '另一个不同用途，会构成相同 ID 的内容冲突。' });
    expect(run('scripts/knowledge-creator-action-demo-draft.mjs', ['--input', input], target).status).toBe(1);
  });
});
