import { describe, expect, it } from 'vitest';
import { validateSessionModelInput } from './session-model-validation';

describe('validateSessionModelInput', () => {
  it('accepts a loopback HTTP endpoint without an API key', () => {
    expect(validateSessionModelInput({
      label: '本地模型',
      baseUrl: 'http://localhost:11434/v1/chat/completions/',
      model: 'qwen-local',
    })).toEqual({
      ok: true,
      value: {
        label: '本地模型',
        baseUrl: 'http://localhost:11434/v1/chat/completions',
        model: 'qwen-local',
        apiKey: null,
      },
    });
  });

  it('rejects cleartext HTTP for a public endpoint', () => {
    expect(validateSessionModelInput({
      label: '不安全接口',
      baseUrl: 'http://example.com/v1/chat/completions',
      model: 'remote-model',
    })).toMatchObject({
      ok: false,
      code: 'MODEL_ENDPOINT_REJECTED',
      field: 'baseUrl',
    });
  });

  it('accepts an IPv6 loopback HTTP endpoint', () => {
    expect(validateSessionModelInput({
      label: 'IPv6 本地模型',
      baseUrl: 'http://[::1]:11434/v1/chat/completions',
      model: 'qwen-local',
    })).toMatchObject({ ok: true });
  });

  it('rejects a non-string API key instead of throwing', () => {
    expect(validateSessionModelInput({
      label: '异常密钥',
      baseUrl: 'https://example.com/v1/chat/completions',
      model: 'remote-model',
      apiKey: 123,
    })).toMatchObject({ ok: false, field: 'apiKey' });
  });
});
