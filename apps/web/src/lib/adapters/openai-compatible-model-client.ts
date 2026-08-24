import type { ModelClient, ModelEvent, ModelInput } from '@wild-force/answer/types';
import type { ModelConfig } from './model-config';

type FetchLike = typeof fetch;
const SYSTEM_PROMPT = '你是野性力量的健身知识助手阿野。只回答一般性的健身、训练、恢复和饮食问题，使用简明中文。不要编造来源，不要给出诊断、药物剂量、个体化康复处方或恢复时间保证。';

function promptFor(input: ModelInput): string {
  return [`用户问题：${input.question}`, `回答依据标签：${input.sourceKind}`, `已审核上下文：${JSON.stringify(input.contexts)}`, '请先给直接结论，再给原因和通用建议。'].join('\n');
}

export class OpenAICompatibleModelClient implements ModelClient {
  constructor(private readonly config: ModelConfig, private readonly fetchImpl: FetchLike = fetch, private readonly timeoutMs = 45_000) {}
  get modelVersion() { return this.config.model; }
  async *stream(input: ModelInput, signal: AbortSignal): AsyncIterable<ModelEvent> {
    if (!this.config.available) { yield { type: 'error', code: 'MODEL_UNAVAILABLE', message: '回答模型尚未配置。' }; return; }
    const controller = new AbortController(); let timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, this.timeoutMs);
    const abort = () => controller.abort(); signal.addEventListener('abort', abort, { once: true });
    try {
      const headers: Record<string, string> = { 'content-type': 'application/json' };
      if (this.config.apiKey) headers.authorization = `Bearer ${this.config.apiKey}`;
      const response = await this.fetchImpl(this.config.baseUrl, { method: 'POST', headers, body: JSON.stringify({ model: this.config.model, stream: true, messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...input.history.flatMap((turn) => [{ role: 'user', content: turn.question }, { role: 'assistant', content: turn.answer }]), { role: 'user', content: promptFor(input) }] }), signal: controller.signal });
      if (!response.ok || !response.body) { yield { type: 'error', code: 'MODEL_UNAVAILABLE', message: '回答模型暂时不可用。' }; return; }
      const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = ''; let sawEvent = false;
      while (true) {
        const { done, value } = await reader.read(); buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done });
        const lines = buffer.split('\n'); buffer = lines.pop() ?? '';
        for (const line of lines) {
          const data = line.trim().startsWith('data:') ? line.trim().slice(5).trim() : ''; if (!data) continue;
          if (data === '[DONE]') { if (!sawEvent) yield { type: 'error', code: 'MODEL_INVALID_RESPONSE', message: '回答模型返回了空内容。' }; return; }
          let parsed: unknown; try { parsed = JSON.parse(data); } catch { yield { type: 'error', code: 'MODEL_INVALID_RESPONSE', message: '回答模型返回了无法解析的内容。' }; return; }
          const delta = parsed && typeof parsed === 'object' && 'choices' in parsed && Array.isArray(parsed.choices) && parsed.choices[0] && typeof parsed.choices[0] === 'object' && 'delta' in parsed.choices[0] ? parsed.choices[0].delta : undefined;
          if (!delta || typeof delta !== 'object') { yield { type: 'error', code: 'MODEL_INVALID_RESPONSE', message: '回答模型返回了无法验证的事件。' }; return; }
          if (typeof delta.content === 'string' && delta.content) { sawEvent = true; yield { type: 'text', text: delta.content }; }
          if (Array.isArray(delta.citation_ids)) for (const sourceId of delta.citation_ids) if (typeof sourceId === 'string') yield { type: 'citation', sourceId };
        }
        if (done) break;
      }
      if (!sawEvent) yield { type: 'error', code: 'MODEL_INVALID_RESPONSE', message: '回答模型返回了空内容。' };
    } catch { if (!signal.aborted) yield { type: 'error', code: timedOut ? 'MODEL_TIMEOUT' : 'MODEL_UNAVAILABLE', message: timedOut ? '回答模型响应超时。' : '回答模型暂时不可用。' }; }
    finally { clearTimeout(timeout); signal.removeEventListener('abort', abort); }
  }
}
