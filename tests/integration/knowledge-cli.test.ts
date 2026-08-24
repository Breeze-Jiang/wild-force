import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { CandidateBundle } from '@wild-force/contracts/knowledge';
import { afterEach, describe, expect, it } from 'vitest';
import { checkKnowledgeUrl } from '../../scripts/knowledge-availability-lib.mjs';
import { buildCompleteFixture } from '../fixtures/knowledge/build-fixture';

const projectRoot = process.cwd();
const temporaryRoots: string[] = [];

async function temporaryRepository() {
  const root = await mkdtemp(path.join(tmpdir(), 'wild-force-cli-'));
  temporaryRoots.push(root);
  return root;
}

async function pathExists(targetPath: string) {
  try {
    await access(targetPath);
    return true;
  } catch {
    return false;
  }
}

function runCli(
  scriptName: string,
  args: string[],
  cwd: string,
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [path.join(projectRoot, 'scripts', scriptName), ...args],
      {
        cwd,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });
    child.once('error', reject);
    child.once('close', (code) => {
      resolve({ code: code ?? -1, stdout: stdout.trim(), stderr: stderr.trim() });
    });
  });
}

function emptyCreatorBundle(): CandidateBundle {
  const creators = buildCompleteFixture().creators.map((creator) => ({
    id: creator.id,
    platform: 'douyin' as const,
    displayedName: creator.displayedName,
    displayedPlatformId: creator.displayedPlatformId,
    professionalReferences: [],
    reviewedTopicScopes: [],
    admissionState: 'candidate' as const,
    restrictionReasons: [],
    commercialSeparation: 'unknown' as const,
    sampleAuditWorkIds: [],
  }));
  return {
    schemaVersion: '1',
    creators,
    sources: [],
    contentItems: [],
    claims: [],
    evidenceRelations: [],
    actionDemos: [],
    creatorSupplements: [],
    reviews: [],
  };
}

async function writeCandidateBundle(
  repositoryRoot: string,
  fileName: string,
  bundle: CandidateBundle,
) {
  const candidatesRoot = path.join(
    repositoryRoot,
    'content',
    'knowledge',
    'candidates',
  );
  await mkdir(candidatesRoot, { recursive: true });
  await writeFile(
    path.join(candidatesRoot, fileName),
    `${JSON.stringify(bundle)}\n`,
    'utf8',
  );
}

async function importCompleteBundle(repositoryRoot: string) {
  const inputPath = path.join(repositoryRoot, 'complete-bundle.json');
  await writeFile(
    inputPath,
    `${JSON.stringify(buildCompleteFixture())}\n`,
    'utf8',
  );
  return runCli(
    'knowledge-import.mjs',
    ['--input', inputPath, '--repository-root', repositoryRoot],
    repositoryRoot,
  );
}

afterEach(async () => {
  await Promise.all(
    temporaryRoots.splice(0).map((root) =>
      rm(root, { recursive: true, force: true }),
    ),
  );
});

describe('controlled knowledge command line workflow', () => {
  it('returns usage exit code 2 for unknown arguments', async () => {
    const repositoryRoot = await temporaryRepository();
    const result = await runCli(
      'knowledge-import.mjs',
      ['--unknown'],
      repositoryRoot,
    );

    expect(result.code).toBe(2);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('Usage:');
  });

  it('rejects invalid input without writing candidate or published data', async () => {
    const repositoryRoot = await temporaryRepository();
    const inputPath = path.join(repositoryRoot, 'invalid-bundle.json');
    await writeFile(inputPath, '{"unreviewed":true}\n', 'utf8');

    const result = await runCli(
      'knowledge-import.mjs',
      ['--input', inputPath, '--repository-root', repositoryRoot],
      repositoryRoot,
    );

    expect(result.code).toBe(1);
    expect(result.stdout).toBe('');
    expect(
      await pathExists(path.join(repositoryRoot, 'content', 'knowledge')),
    ).toBe(false);
  });

  it('rejects repository paths whose real destination escapes through a link', async () => {
    const repositoryRoot = await temporaryRepository();
    const outsideRoot = await temporaryRepository();
    const inputPath = path.join(repositoryRoot, 'complete-bundle.json');
    await writeFile(
      inputPath,
      `${JSON.stringify(buildCompleteFixture())}\n`,
      'utf8',
    );
    await symlink(
      outsideRoot,
      path.join(repositoryRoot, 'content'),
      process.platform === 'win32' ? 'junction' : 'dir',
    );

    const result = await runCli(
      'knowledge-import.mjs',
      ['--input', inputPath, '--repository-root', repositoryRoot],
      repositoryRoot,
    );

    expect(result.code).toBe(2);
    expect(result.stderr).toContain('inside the repository root');
    expect(await pathExists(path.join(outsideRoot, 'knowledge'))).toBe(false);
  });

  it('atomically imports a strict bundle as candidates and appends reviews only', async () => {
    const repositoryRoot = await temporaryRepository();
    const result = await importCompleteBundle(repositoryRoot);

    expect(result.code).toBe(0);
    const output = JSON.parse(result.stdout) as {
      status: string;
      candidateFile: string;
      reviewRecordsAppended: number;
    };
    expect(output).toMatchObject({
      status: 'imported',
      candidateFile: 'content/knowledge/candidates/complete-bundle.json',
      reviewRecordsAppended: 1,
    });
    const stored = JSON.parse(
      await readFile(
        path.join(
          repositoryRoot,
          'content',
          'knowledge',
          'candidates',
          'complete-bundle.json',
        ),
        'utf8',
      ),
    ) as CandidateBundle;
    expect(stored.reviews).toEqual([]);
    expect(
      (
        await readFile(
          path.join(
            repositoryRoot,
            'content',
            'knowledge',
            'reviews',
            'reviews.jsonl',
          ),
          'utf8',
        )
      )
        .trim()
        .split(/\r?\n/),
    ).toHaveLength(1);
    expect(
      await pathExists(
        path.join(repositoryRoot, 'content', 'knowledge', 'published'),
      ),
    ).toBe(false);
  });

  it('allows a later bundle to reference records imported by an earlier bundle', async () => {
    const repositoryRoot = await temporaryRepository();
    expect((await importCompleteBundle(repositoryRoot)).code).toBe(0);
    const complete = buildCompleteFixture();
    const relation = {
      ...complete.evidenceRelations[0]!,
      id: 'relation-cross-bundle-verification',
    };
    const inputPath = path.join(repositoryRoot, 'relation-bundle.json');
    await writeFile(
      inputPath,
      `${JSON.stringify({
        schemaVersion: '1',
        creators: [],
        sources: [],
        contentItems: [],
        claims: [],
        evidenceRelations: [relation],
        actionDemos: [],
        reviews: [],
      })}\n`,
      'utf8',
    );

    const result = await runCli(
      'knowledge-import.mjs',
      ['--input', inputPath, '--repository-root', repositoryRoot],
      repositoryRoot,
    );

    expect(result.code).toBe(0);
    expect(
      await pathExists(
        path.join(
          repositoryRoot,
          'content',
          'knowledge',
          'candidates',
          'relation-bundle.json',
        ),
      ),
    ).toBe(true);
  });

  it('validates complete candidates and emits exact JSON counts', async () => {
    const repositoryRoot = await temporaryRepository();
    expect((await importCompleteBundle(repositoryRoot)).code).toBe(0);

    const result = await runCli(
      'knowledge-validate.mjs',
      ['--candidate'],
      repositoryRoot,
    );

    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      mode: 'candidate',
      errors: [],
      summary: {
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
      },
    });
  });

  it('reports exact creator deficits and exits 1 while thresholds are unmet', async () => {
    const repositoryRoot = await temporaryRepository();
    await writeCandidateBundle(
      repositoryRoot,
      'creator-bundle.json',
      emptyCreatorBundle(),
    );

    const result = await runCli(
      'knowledge-creator-deficit.mjs',
      [],
      repositoryRoot,
    );

    expect(result.code).toBe(1);
    expect(JSON.parse(result.stdout)).toEqual({
      status: 'incomplete',
      creators: [
        {
          creatorId: 'creator-douyin-kaishengwang',
          candidateCount: 0,
          publishedCount: 0,
          candidateLinksRequired: 20,
          publishedWorksRequired: 10,
        },
        {
          creatorId: 'creator-douyin-tanchengyi',
          candidateCount: 0,
          publishedCount: 0,
          candidateLinksRequired: 20,
          publishedWorksRequired: 10,
        },
      ],
    });
  });

  it('rejects an invalid creator share-link intake file', async () => {
    const repositoryRoot = await temporaryRepository();
    await writeCandidateBundle(
      repositoryRoot,
      'creator-bundle.json',
      emptyCreatorBundle(),
    );
    await writeFile(
      path.join(
        repositoryRoot,
        'content',
        'knowledge',
        'candidates',
        'creator-share-links.json',
      ),
      `${JSON.stringify([
        {
          creatorId: 'creator-douyin-tanchengyi',
          publicShareUrl: 'javascript:alert(1)',
          providedAt: '2026-08-06T00:00:00.000+00:00',
          providedBy: 'product-owner',
          unreviewedPayload: true,
        },
      ])}\n`,
      'utf8',
    );

    const result = await runCli(
      'knowledge-creator-deficit.mjs',
      [],
      repositoryRoot,
    );

    expect(result.code).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('share links are missing or invalid');
  });

  it.each([
    [
      'an unknown creator',
      [
        {
          creatorId: 'creator-douyin-unknown',
          publicShareUrl: 'https://v.douyin.com/unknown/',
          providedAt: '2026-08-06T00:00:00.000+00:00',
          providedBy: 'product-owner',
        },
      ],
    ],
    [
      'a duplicate public URL',
      [
        {
          creatorId: 'creator-douyin-tanchengyi',
          publicShareUrl: 'https://v.douyin.com/duplicate/',
          providedAt: '2026-08-06T00:00:00.000+00:00',
          providedBy: 'product-owner',
        },
        {
          creatorId: 'creator-douyin-kaishengwang',
          publicShareUrl: 'https://v.douyin.com/duplicate/',
          providedAt: '2026-08-06T00:01:00.000+00:00',
          providedBy: 'product-owner',
        },
      ],
    ],
  ])('rejects %s in creator share links', async (_label, shareLinks) => {
    const repositoryRoot = await temporaryRepository();
    await writeCandidateBundle(
      repositoryRoot,
      'creator-bundle.json',
      emptyCreatorBundle(),
    );
    await writeFile(
      path.join(
        repositoryRoot,
        'content',
        'knowledge',
        'candidates',
        'creator-share-links.json',
      ),
      `${JSON.stringify(shareLinks)}\n`,
      'utf8',
    );

    const result = await runCli(
      'knowledge-creator-deficit.mjs',
      [],
      repositoryRoot,
    );

    expect(result.code).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('share links are missing or invalid');
  });

  it('counts only eligible creator works backed by registered public links', async () => {
    const repositoryRoot = await temporaryRepository();
    const complete = buildCompleteFixture();
    await writeCandidateBundle(
      repositoryRoot,
      'creator-bundle.json',
      complete,
    );
    const shareLinks = complete.contentItems.flatMap((item) =>
      item.origin.kind === 'creator'
        ? [
            {
              creatorId: item.origin.creatorId,
              publicShareUrl: item.originalUrl,
              providedAt: '2026-08-06T00:00:00.000+00:00',
              providedBy: 'product-owner',
            },
          ]
        : [],
    );
    await writeFile(
      path.join(
        repositoryRoot,
        'content',
        'knowledge',
        'candidates',
        'creator-share-links.json',
      ),
      `${JSON.stringify(shareLinks)}\n`,
      'utf8',
    );

    const result = await runCli(
      'knowledge-creator-deficit.mjs',
      [],
      repositoryRoot,
    );

    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      status: 'complete',
      creators: [
        {
          creatorId: 'creator-douyin-kaishengwang',
          candidateLinksRequired: 0,
          publishedWorksRequired: 0,
        },
        {
          creatorId: 'creator-douyin-tanchengyi',
          candidateLinksRequired: 0,
          publishedWorksRequired: 0,
        },
      ],
    });
  });

  it('does not create an active pointer when publication gates fail', async () => {
    const repositoryRoot = await temporaryRepository();
    await writeCandidateBundle(
      repositoryRoot,
      'creator-bundle.json',
      emptyCreatorBundle(),
    );

    const result = await runCli(
      'knowledge-publish.mjs',
      ['--version', '2026-08-06.1'],
      repositoryRoot,
    );

    expect(result.code).toBe(1);
    expect(
      await pathExists(
        path.join(
          repositoryRoot,
          'content',
          'knowledge',
          'published',
          'active.json',
        ),
      ),
    ).toBe(false);
  });

  it('publishes, then audits all pre-publication and runtime thresholds', async () => {
    const repositoryRoot = await temporaryRepository();
    expect((await importCompleteBundle(repositoryRoot)).code).toBe(0);

    const published = await runCli(
      'knowledge-publish.mjs',
      ['--version', '2026-08-06.1'],
      repositoryRoot,
    );
    expect(published.code).toBe(0);

    const validated = await runCli(
      'knowledge-validate.mjs',
      ['--published'],
      repositoryRoot,
    );
    expect(validated.code).toBe(0);
    expect(JSON.parse(validated.stdout)).toMatchObject({
      mode: 'published',
      snapshotVersion: '2026-08-06.1',
      errors: [],
      summary: {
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
      },
    });
  });

  it('publishes and audits an authority-core profile without creator supplements', async () => {
    const repositoryRoot = await temporaryRepository();
    expect((await importCompleteBundle(repositoryRoot)).code).toBe(0);

    const published = await runCli(
      'knowledge-publish.mjs',
      ['--version', '2026-08-07.1', '--profile', 'authority-core'],
      repositoryRoot,
    );
    expect(published.code).toBe(0);
    expect(JSON.parse(published.stdout)).toMatchObject({
      status: 'published',
      profile: 'authority-core',
      summary: {
        authoritativeSourceCount: 25,
        creatorCandidateCounts: {},
        creatorPublishedCounts: {},
        coveredTopicCount: 13,
        coveredMovementCount: 0,
      },
    });

    const validated = await runCli(
      'knowledge-validate.mjs',
      ['--published'],
      repositoryRoot,
    );
    expect(validated.code).toBe(0);
    expect(JSON.parse(validated.stdout)).toMatchObject({
      mode: 'published',
      profile: 'authority-core',
      errors: [],
    });

    const snapshot = JSON.parse(
      await readFile(
        path.join(
          repositoryRoot,
          'content',
          'knowledge',
          'published',
          '2026-08-07.1',
          'snapshot.json',
        ),
        'utf8',
      ),
    );
    expect(snapshot.creators).toEqual([]);
    expect(snapshot.actionDemos).toEqual([]);
    expect(snapshot.creatorSupplements ?? []).toEqual([]);
    expect(
      snapshot.contentItems.every(({ origin }) => origin.kind === 'source'),
    ).toBe(true);
  });

  it('generates a local review report with provenance and warnings', async () => {
    const repositoryRoot = await temporaryRepository();
    expect((await importCompleteBundle(repositoryRoot)).code).toBe(0);
    const reportPath = path.join(repositoryRoot, 'docs', 'qa', 'review.md');

    const result = await runCli(
      'knowledge-review-report.mjs',
      ['--output', reportPath],
      repositoryRoot,
    );

    expect(result.code).toBe(0);
    const report = await readFile(reportPath, 'utf8');
    expect(report).toContain('# 野性力量知识审核报告');
    expect(report).toContain('原始链接');
    expect(report).toContain('证据关系');
    expect(report).toContain('广告/风险/身份警告');
    expect(report).toContain('审核动作清单');
    expect(report).toContain('权威来源逐条核验');
    expect(report).toContain('source-synthetic-01');
    expect(report).toContain('创作者作品逐条核验');
    expect(report).toContain('content-creator-douyin-kaishengwang-work-01');
    expect(report).toContain('商业内容分离状态');
    expect(report).toContain('无自动警告，仍需人工复核');
  });

  it.each([401, 403, 429])(
    'records %i as access-blocked without retrying the URL',
    async (statusCode) => {
    const repositoryRoot = await temporaryRepository();
    let requestCount = 0;
    const server = createServer((_request, response) => {
      requestCount += 1;
      response.writeHead(statusCode, {
        'content-type': 'text/plain; charset=utf-8',
      });
      response.end('access blocked');
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    try {
      const address = server.address();
      if (address === null || typeof address === 'string') {
        throw new Error('Expected a local TCP address.');
      }
      const url = `http://127.0.0.1:${address.port}/blocked`;
      const inputPath = path.join(repositoryRoot, 'availability.json');
      await writeFile(
        inputPath,
        `${JSON.stringify({ urls: [url] })}\n`,
        'utf8',
      );

      const result = await runCli(
        'knowledge-check-availability.mjs',
        ['--input', inputPath],
        repositoryRoot,
      );

      expect(result.code).toBe(1);
      expect(JSON.parse(result.stdout)).toEqual({
        results: [
          {
            url,
            status: 'access-blocked',
            httpStatus: statusCode,
          },
        ],
      });
      expect(requestCount).toBe(1);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
    },
  );

  it('records a login or captcha interstitial as access-blocked', async () => {
    const repositoryRoot = await temporaryRepository();
    let requestCount = 0;
    const server = createServer((_request, response) => {
      requestCount += 1;
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      response.end('<p>登录后继续</p>');
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    try {
      const address = server.address();
      if (address === null || typeof address === 'string') {
        throw new Error('Expected a local TCP address.');
      }
      const url = `http://127.0.0.1:${address.port}/login`;
      const inputPath = path.join(repositoryRoot, 'availability.json');
      await writeFile(
        inputPath,
        `${JSON.stringify({ urls: [url] })}\n`,
        'utf8',
      );

      const result = await runCli(
        'knowledge-check-availability.mjs',
        ['--input', inputPath],
        repositoryRoot,
      );

      expect(result.code).toBe(1);
      expect(JSON.parse(result.stdout)).toEqual({
        results: [
          {
            url,
            status: 'access-blocked',
            httpStatus: 200,
          },
        ],
      });
      expect(requestCount).toBe(1);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });

  it('returns unknown after one timed-out request without retrying', async () => {
    let requestCount = 0;
    const server = createServer(() => {
      requestCount += 1;
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    try {
      const address = server.address();
      if (address === null || typeof address === 'string') {
        throw new Error('Expected a local TCP address.');
      }
      const url = `http://127.0.0.1:${address.port}/timeout`;

      await expect(checkKnowledgeUrl(url, 25)).resolves.toEqual({
        url,
        status: 'unknown',
      });
      expect(requestCount).toBe(1);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });
});
