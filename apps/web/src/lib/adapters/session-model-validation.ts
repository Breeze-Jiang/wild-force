import type { PublicModelConfig } from './model-config';

export type SessionModelInput = {
  label: string;
  baseUrl: string;
  model: string;
  apiKey?: string;
};

export type SessionModelValidationError = {
  ok: false;
  code: 'MODEL_CONFIG_INVALID' | 'MODEL_ENDPOINT_REJECTED';
  field: 'label' | 'baseUrl' | 'model' | 'apiKey';
  message: string;
};

export type SessionModelValidationResult =
  | { ok: true; value: { label: string; baseUrl: string; model: string; apiKey: string | null } }
  | SessionModelValidationError;

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function normalizedHostname(hostname: string): string {
  const value = hostname.toLowerCase();
  return value.startsWith('[') && value.endsWith(']') ? value.slice(1, -1) : value;
}

function invalid(field: SessionModelValidationError['field'], message: string): SessionModelValidationError {
  return { ok: false, code: 'MODEL_CONFIG_INVALID', field, message };
}

export function validateSessionModelInput(input: unknown): SessionModelValidationResult {
  if (!input || typeof input !== 'object') return invalid('label', '模型配置格式无效。');
  const value = input as Record<string, unknown>;
  const label = typeof value.label === 'string' ? value.label.trim() : '';
  const baseUrl = typeof value.baseUrl === 'string' ? value.baseUrl.trim() : '';
  const model = typeof value.model === 'string' ? value.model.trim() : '';
  if ('apiKey' in value && typeof value.apiKey !== 'string') return invalid('apiKey', 'API Key 格式无效。');
  const apiKey = typeof value.apiKey === 'string' ? value.apiKey.trim() : '';
  if (!label || label.length > 80) return invalid('label', '模型名称需为 1-80 个字符。');
  if (!model || model.length > 200) return invalid('model', '模型标识需为 1-200 个字符。');
  if (!baseUrl || baseUrl.length > 2000) return invalid('baseUrl', '接口地址需为 1-2000 个字符。');
  if (apiKey.length > 1000) return invalid('apiKey', 'API Key 长度无效。');

  let parsed: URL;
  try { parsed = new URL(baseUrl); } catch { return { ...invalid('baseUrl', '接口地址必须是有效的 HTTP(S) 地址。'), code: 'MODEL_ENDPOINT_REJECTED' }; }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return { ...invalid('baseUrl', '接口地址必须使用 HTTP 或 HTTPS。'), code: 'MODEL_ENDPOINT_REJECTED' };
  if (parsed.username || parsed.password || parsed.hash) return { ...invalid('baseUrl', '接口地址不能包含账号、密码或片段。'), code: 'MODEL_ENDPOINT_REJECTED' };
  if (parsed.protocol === 'http:' && !LOOPBACK_HOSTS.has(normalizedHostname(parsed.hostname))) return { ...invalid('baseUrl', '公网接口必须使用 HTTPS。'), code: 'MODEL_ENDPOINT_REJECTED' };
  return { ok: true, value: { label, baseUrl: parsed.toString().replace(/\/$/, ''), model, apiKey: apiKey || null } };
}

export function toSessionPublicModel(config: { label: string; model: string }): PublicModelConfig {
  return { id: 'session-model', label: config.label, provider: 'custom', model: config.model };
}

export { LOOPBACK_HOSTS };
