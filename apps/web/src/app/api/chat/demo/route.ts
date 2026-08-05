import {
  DEMO_ANSWER_ID,
  DEMO_CHAT_QUESTION,
  demoChatErrorSchema,
  demoChatRequestSchema,
} from '@wild-force/contracts/demo-chat';
import type {
  DemoChatEvent,
  DemoChatRequest,
} from '@wild-force/contracts/demo-chat';
import {
  DEMO_ANSWER_BLOCKS,
  DEMO_SOURCES,
} from '../../../../features/formal-shell/demo-answer-content';

export const runtime = 'nodejs';

const encoder = new TextEncoder();
const BLOCK_DELAY_MS = 650;
const FINAL_DELAY_MS = 350;

export type DemoDelay = (
  milliseconds: number,
  signal: AbortSignal,
) => Promise<boolean>;

function abortableDelay(
  milliseconds: number,
  signal: AbortSignal,
): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false);

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve(true);
    }, milliseconds);

    function onAbort() {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      resolve(false);
    }

    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export function createDemoChatResponse(
  payload: DemoChatRequest,
  requestSignal: AbortSignal,
  delay: DemoDelay = abortableDelay,
): Response {
  const lifecycle = new AbortController();
  let readerCancelled = false;

  const abortFromRequest = () => lifecycle.abort();
  if (requestSignal.aborted) lifecycle.abort();
  else requestSignal.addEventListener('abort', abortFromRequest, { once: true });

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: DemoChatEvent) => {
        if (lifecycle.signal.aborted || readerCancelled) return false;
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        return true;
      };

      const finish = () => {
        if (!readerCancelled) controller.close();
      };

      void (async () => {
        try {
          if (
            !send({
              type: 'answer-start',
              answerId: DEMO_ANSWER_ID,
              evidenceKind: 'static-demo',
            })
          ) {
            finish();
            return;
          }

          if (!(await delay(BLOCK_DELAY_MS, lifecycle.signal))) {
            finish();
            return;
          }
          if (
            !send({
              type: 'answer-block',
              answerId: DEMO_ANSWER_ID,
              index: 0,
              block: DEMO_ANSWER_BLOCKS[0],
            })
          ) {
            return;
          }

          if (payload.scenario === 'failure') {
            if (!(await delay(FINAL_DELAY_MS, lifecycle.signal))) {
              finish();
              return;
            }
            send({
              type: 'answer-error',
              answerId: DEMO_ANSWER_ID,
              code: 'DEMO_STREAM_INTERRUPTED',
              message: '本地演示流已中断，请重试。',
            });
            finish();
            return;
          }

          if (!(await delay(BLOCK_DELAY_MS, lifecycle.signal))) {
            finish();
            return;
          }
          if (
            !send({
              type: 'answer-block',
              answerId: DEMO_ANSWER_ID,
              index: 1,
              block: DEMO_ANSWER_BLOCKS[1],
            })
          ) {
            return;
          }

          if (!(await delay(BLOCK_DELAY_MS, lifecycle.signal))) {
            finish();
            return;
          }
          if (
            !send({
              type: 'answer-block',
              answerId: DEMO_ANSWER_ID,
              index: 2,
              block: DEMO_ANSWER_BLOCKS[2],
            })
          ) {
            return;
          }

          if (!(await delay(FINAL_DELAY_MS, lifecycle.signal))) {
            finish();
            return;
          }
          if (
            !send({
              type: 'answer-sources',
              answerId: DEMO_ANSWER_ID,
              sources: DEMO_SOURCES,
            })
          ) {
            return;
          }
          send({ type: 'answer-complete', answerId: DEMO_ANSWER_ID });
          finish();
        } catch (error) {
          if (!lifecycle.signal.aborted && !readerCancelled) {
            controller.error(error);
          }
        } finally {
          requestSignal.removeEventListener('abort', abortFromRequest);
        }
      })();
    },
    cancel() {
      readerCancelled = true;
      lifecycle.abort();
      requestSignal.removeEventListener('abort', abortFromRequest);
    },
  });

  return new Response(stream, {
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'application/x-ndjson; charset=utf-8',
    },
  });
}

function errorResponse(
  body: {
    error: 'INVALID_REQUEST' | 'UNSUPPORTED_QUESTION';
    message: string;
  },
  status: 400 | 422,
) {
  return Response.json(demoChatErrorSchema.parse(body), { status });
}

export async function POST(request: Request): Promise<Response> {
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

  const parsed = demoChatRequestSchema.safeParse(input);
  if (!parsed.success) {
    return errorResponse(
      { error: 'INVALID_REQUEST', message: '请求格式无效。' },
      400,
    );
  }
  if (parsed.data.question !== DEMO_CHAT_QUESTION) {
    return errorResponse(
      {
        error: 'UNSUPPORTED_QUESTION',
        message: '当前本地演示仅支持指定问题。',
      },
      422,
    );
  }

  return createDemoChatResponse(parsed.data, request.signal);
}
