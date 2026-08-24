import { liveChatEventSchema, type LiveChatEvent } from '@wild-force/contracts/live-chat';

export class LiveStreamProtocolError extends Error {}

type StatusKind = Extract<LiveChatEvent, { type: 'status' }>['kind'];

type ProtocolState = {
  answerId: string;
  clientRequestId: string;
  sawStatus: boolean;
  sawBody: boolean;
  nextSequence: number;
  terminal: boolean;
  lastStatus: StatusKind | null;
};

function createProtocolState(event: LiveChatEvent): ProtocolState {
  if (event.type !== 'status') throw new LiveStreamProtocolError('回答数据顺序无效。');
  if (event.kind !== 'retrieving' && event.kind !== 'safety-boundary') {
    throw new LiveStreamProtocolError('回答数据顺序无效。');
  }
  return {
    answerId: event.answerId,
    clientRequestId: event.clientRequestId,
    sawStatus: true,
    sawBody: false,
    nextSequence: 0,
    terminal: false,
    lastStatus: event.kind,
  };
}

function validateEvent(event: LiveChatEvent, state: ProtocolState) {
  if (event.answerId !== state.answerId || event.clientRequestId !== state.clientRequestId) {
    throw new LiveStreamProtocolError('回答身份不一致。');
  }
  if (state.terminal) throw new LiveStreamProtocolError('回答已结束却收到后续数据。');
  if (event.type === 'status') {
    if (state.sawBody || state.lastStatus !== 'retrieving' || event.kind !== 'composing') {
      throw new LiveStreamProtocolError('回答状态顺序无效。');
    }
    state.lastStatus = event.kind;
    return;
  }
  if (event.type === 'delta') {
    if (!state.sawStatus || event.sequence !== state.nextSequence) {
      throw new LiveStreamProtocolError('回答块顺序无效。');
    }
    state.sawBody = true;
    state.nextSequence += 1;
    return;
  }
  if (event.type === 'citation') {
    if (!state.sawStatus) throw new LiveStreamProtocolError('回答引用顺序无效。');
    state.sawBody = true;
    return;
  }
  if (event.type === 'reference-media') {
    if (!state.sawBody) throw new LiveStreamProtocolError('媒体参考顺序无效。');
    return;
  }
  if (event.type === 'done' || event.type === 'error') state.terminal = true;
}

export async function parseLiveChatResponse(
  response: Response,
  onEvent: (event: LiveChatEvent) => void,
) {
  if (!response.body) throw new LiveStreamProtocolError('响应没有内容。');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let protocol: ProtocolState | null = null;
  let terminal = false;
  const accept = (line: string) => {
    let event: LiveChatEvent;
    try {
      event = liveChatEventSchema.parse(JSON.parse(line));
    } catch {
      throw new LiveStreamProtocolError('回答数据无效。');
    }
    if (!protocol) protocol = createProtocolState(event);
    else validateEvent(event, protocol);
    if (event.type === 'done' || event.type === 'error') terminal = true;
    onEvent(event);
  };
  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.trim()) continue;
      accept(line);
    }
    if (done) break;
  }
  if (buffer.trim()) {
    accept(buffer);
  }
  if (!terminal) throw new LiveStreamProtocolError('回答未正常结束。');
}
