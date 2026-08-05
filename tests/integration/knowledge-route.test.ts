import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  handleKnowledgeSearch,
  POST,
} from '../../apps/web/src/app/api/knowledge/search/route';

const temporaryRoots: string[] = [];

function request(body: string, contentType = 'application/json') {
  return new Request('http://localhost/api/knowledge/search', {
    method: 'POST',
    headers: { 'content-type': contentType },
    body,
  });
}

async function temporaryPublishedRoot() {
  const root = await mkdtemp(path.join(tmpdir(), 'wild-force-route-'));
  temporaryRoots.push(root);
  return path.join(root, 'published');
}

afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(
    temporaryRoots.splice(0).map((root) =>
      rm(root, { recursive: true, force: true }),
    ),
  );
});

describe('knowledge search route', () => {
  it.each([
    ['wrong content type', request('{}', 'text/plain')],
    ['malformed JSON', request('{')],
    ['unknown field', request(JSON.stringify({ query: '训练频率', extra: true }))],
    ['overlong query', request(JSON.stringify({ query: 'x'.repeat(201) }))],
  ])('returns 400 for %s', async (_label, invalidRequest) => {
    const response = await POST(invalidRequest);

    expect(response.status).toBe(400);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      error: 'INVALID_REQUEST',
      message: '请求格式无效。',
    });
  });

  it('returns matched, insufficient and medical outcomes from the test snapshot', async () => {
    vi.stubEnv('APP_ENV', 'test');

    const matched = await POST(
      request(JSON.stringify({ query: '新手一周练几次力量训练' })),
    );
    expect(matched.status).toBe(200);
    expect(matched.headers.get('cache-control')).toBe('no-store');
    const matchedBody = await matched.json();
    expect(matchedBody).toMatchObject({
      outcome: 'matched',
      snapshotVersion: '2026-08-06.1',
      query: '新手一周练几次力量训练',
    });
    expect(JSON.stringify(matchedBody)).not.toContain('candidate-only-secret');

    const insufficient = await POST(
      request(JSON.stringify({ query: '完全未知的问题' })),
    );
    expect(insufficient.status).toBe(200);
    expect(await insufficient.json()).toMatchObject({
      outcome: 'insufficient-evidence',
      snapshotVersion: '2026-08-06.1',
    });

    const medical = await POST(
      request(JSON.stringify({ query: '膝盖疼怎么康复' })),
    );
    expect(medical.status).toBe(200);
    expect(await medical.json()).toMatchObject({
      outcome: 'medical-safety-boundary',
      snapshotVersion: '2026-08-06.1',
    });
  });

  it('returns 503 without exposing paths when no snapshot is published', async () => {
    const publishedRoot = await temporaryPublishedRoot();
    const response = await handleKnowledgeSearch(
      request(JSON.stringify({ query: '训练频率' })),
      publishedRoot,
    );

    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      error: 'KNOWLEDGE_NOT_PUBLISHED',
      message: '知识库尚未发布。',
    });
  });

  it('returns a stable 500 response for an invalid active snapshot', async () => {
    const publishedRoot = await temporaryPublishedRoot();
    await mkdir(publishedRoot, { recursive: true });
    await writeFile(path.join(publishedRoot, 'active.json'), '{', 'utf8');

    const response = await handleKnowledgeSearch(
      request(JSON.stringify({ query: '训练频率' })),
      publishedRoot,
    );
    const body = await response.json();

    expect(response.status).toBe(500);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(body).toEqual({
      error: 'KNOWLEDGE_SNAPSHOT_INVALID',
      message: '知识库快照无效。',
    });
    expect(JSON.stringify(body)).not.toContain(publishedRoot);
    expect(JSON.stringify(body)).not.toContain('Zod');
  });
});
