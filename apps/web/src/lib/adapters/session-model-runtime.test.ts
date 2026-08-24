import { describe, expect, it } from 'vitest';
import {
  isLoopbackSessionRequest,
  isTrustedSessionModelMutation,
  sessionModelSettingsEnabled,
} from './session-model-runtime';

describe('session model request boundary', () => {
  it('disables session settings in production', () => {
    expect(sessionModelSettingsEnabled({ APP_ENV: 'production' })).toBe(false);
    expect(sessionModelSettingsEnabled({ APP_ENV: 'development', NODE_ENV: 'production' })).toBe(false);
    expect(sessionModelSettingsEnabled({ APP_ENV: 'development' })).toBe(true);
  });

  it('allows only loopback request targets', () => {
    expect(isLoopbackSessionRequest(new Request('http://localhost:3000/api/models/session'))).toBe(true);
    expect(isLoopbackSessionRequest(new Request('http://[::1]:3000/api/models/session'))).toBe(true);
    expect(isLoopbackSessionRequest(new Request('https://wild-force.example/api/models/session'))).toBe(false);
  });

  it('rejects cross-site model mutations', () => {
    expect(isTrustedSessionModelMutation(new Request('http://localhost:3000/api/models/session', {
      method: 'PUT',
      headers: { origin: 'http://localhost:3000', 'sec-fetch-site': 'same-origin' },
    }))).toBe(true);
    expect(isTrustedSessionModelMutation(new Request('http://localhost:3000/api/models/session', {
      method: 'PUT',
      headers: { origin: 'https://attacker.example', 'sec-fetch-site': 'cross-site' },
    }))).toBe(false);
  });
});
