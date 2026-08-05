import {
  DEMO_ANSWER_ID,
  demoChatEventSchema,
} from '@wild-force/contracts/demo-chat';
import type { DemoChatEvent } from '@wild-force/contracts/demo-chat';

const MAX_LINE_BYTES = 32 * 1024;
const MAX_EVENTS = 16;
const byteCounter = new TextEncoder();

export class DemoStreamProtocolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DemoStreamProtocolError';
  }
}

class DemoEventSequence {
  private started = false;
  private nextBlock = 0;
  private hasSources = false;
  private terminal = false;

  accept(event: DemoChatEvent) {
    if (this.terminal) {
      throw new DemoStreamProtocolError('演示流在终止事件后仍有数据');
    }
    if (event.answerId !== DEMO_ANSWER_ID) {
      throw new DemoStreamProtocolError('演示流回答标识不匹配');
    }

    if (event.type === 'answer-start') {
      if (this.started) {
        throw new DemoStreamProtocolError('演示流重复开始');
      }
      this.started = true;
      return;
    }
    if (!this.started) {
      throw new DemoStreamProtocolError('演示流缺少开始事件');
    }

    if (event.type === 'answer-block') {
      if (event.index !== this.nextBlock || this.hasSources) {
        throw new DemoStreamProtocolError('演示回答块顺序无效');
      }
      this.nextBlock += 1;
      return;
    }
    if (event.type === 'answer-sources') {
      if (this.nextBlock !== 3 || this.hasSources) {
        throw new DemoStreamProtocolError('演示来源出现顺序无效');
      }
      this.hasSources = true;
      return;
    }
    if (event.type === 'answer-complete') {
      if (!this.hasSources || this.nextBlock !== 3) {
        throw new DemoStreamProtocolError('演示回答在来源前完成');
      }
      this.terminal = true;
      return;
    }
    if (this.nextBlock !== 1 || this.hasSources) {
      throw new DemoStreamProtocolError('演示错误事件顺序无效');
    }
    this.terminal = true;
  }

  assertTerminal() {
    if (!this.terminal) {
      throw new DemoStreamProtocolError('演示流提前结束');
    }
  }
}

function assertLineSize(line: string) {
  if (byteCounter.encode(line).byteLength > MAX_LINE_BYTES) {
    throw new DemoStreamProtocolError('演示流单行超过 32 KiB');
  }
}

export async function parseDemoChatResponse(
  response: Response,
  onEvent: (event: DemoChatEvent) => void,
): Promise<void> {
  const contentType = response.headers.get('content-type')?.toLowerCase();
  if (!contentType?.startsWith('application/x-ndjson')) {
    throw new DemoStreamProtocolError('演示流响应类型无效');
  }
  if (!response.body) {
    throw new DemoStreamProtocolError('演示流缺少响应体');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const sequence = new DemoEventSequence();
  let buffer = '';
  let eventCount = 0;

  const processLine = (line: string) => {
    if (line.length === 0) return;
    assertLineSize(line);
    eventCount += 1;
    if (eventCount > MAX_EVENTS) {
      throw new DemoStreamProtocolError('演示流事件超过 16 个');
    }

    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      throw new DemoStreamProtocolError('演示流包含无效 JSON');
    }
    const parsed = demoChatEventSchema.safeParse(value);
    if (!parsed.success) {
      throw new DemoStreamProtocolError('演示流事件格式无效');
    }
    sequence.accept(parsed.data);
    onEvent(parsed.data);
  };

  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      buffer += decoder.decode(result.value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) processLine(line);
      assertLineSize(buffer);
    }
    buffer += decoder.decode();
    if (buffer.length > 0) processLine(buffer);
    sequence.assertTerminal();
  } catch (error) {
    await reader.cancel(error).catch(() => undefined);
    if (error instanceof DemoStreamProtocolError) throw error;
    throw new DemoStreamProtocolError('演示流无法解析');
  } finally {
    reader.releaseLock();
  }
}
