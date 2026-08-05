import path from 'node:path';
import {
  knowledgeSearchErrorSchema,
  knowledgeSearchRequestSchema,
  knowledgeSearchResponseSchema,
} from '@wild-force/contracts/knowledge';
import {
  KnowledgeLoadError,
  loadActiveSnapshot,
} from '@wild-force/knowledge/load';
import {
  findRepositoryRoot,
  resolveKnowledgePaths,
} from '@wild-force/knowledge/paths';
import { searchKnowledge } from '@wild-force/knowledge/search';

export const runtime = 'nodejs';

const noStoreHeaders = { 'Cache-Control': 'no-store' } as const;

function errorResponse(
  body:
    | {
        error: 'INVALID_REQUEST';
        message: '请求格式无效。';
      }
    | {
        error: 'KNOWLEDGE_NOT_PUBLISHED';
        message: '知识库尚未发布。';
      }
    | {
        error: 'KNOWLEDGE_SNAPSHOT_INVALID';
        message: '知识库快照无效。';
      },
  status: 400 | 500 | 503,
) {
  return Response.json(knowledgeSearchErrorSchema.parse(body), {
    status,
    headers: noStoreHeaders,
  });
}

function resolvePublishedRoot() {
  const repositoryRoot = findRepositoryRoot(process.cwd());
  if (process.env.APP_ENV === 'test') {
    return path.join(
      repositoryRoot,
      'tests',
      'fixtures',
      'knowledge',
      'published',
    );
  }
  return resolveKnowledgePaths(repositoryRoot).publishedRoot;
}

export async function handleKnowledgeSearch(
  request: Request,
  publishedRoot: string,
): Promise<Response> {
  const contentType = request.headers
    .get('content-type')
    ?.split(';', 1)[0]
    ?.trim()
    .toLowerCase();
  if (contentType !== 'application/json') {
    return errorResponse(
      { error: 'INVALID_REQUEST', message: '请求格式无效。' },
      400,
    );
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return errorResponse(
      { error: 'INVALID_REQUEST', message: '请求格式无效。' },
      400,
    );
  }

  const parsed = knowledgeSearchRequestSchema.safeParse(input);
  if (!parsed.success) {
    return errorResponse(
      { error: 'INVALID_REQUEST', message: '请求格式无效。' },
      400,
    );
  }

  try {
    const snapshot = await loadActiveSnapshot(publishedRoot);
    const result = searchKnowledge(snapshot, parsed.data);
    return Response.json(knowledgeSearchResponseSchema.parse(result), {
      headers: noStoreHeaders,
    });
  } catch (error) {
    if (
      error instanceof KnowledgeLoadError &&
      error.code === 'KNOWLEDGE_NOT_PUBLISHED'
    ) {
      return errorResponse(
        { error: 'KNOWLEDGE_NOT_PUBLISHED', message: '知识库尚未发布。' },
        503,
      );
    }
    return errorResponse(
      { error: 'KNOWLEDGE_SNAPSHOT_INVALID', message: '知识库快照无效。' },
      500,
    );
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    return handleKnowledgeSearch(request, resolvePublishedRoot());
  } catch {
    return errorResponse(
      { error: 'KNOWLEDGE_SNAPSHOT_INVALID', message: '知识库快照无效。' },
      500,
    );
  }
}
