import { describe, expect, it } from 'vitest';
import {
  parseIdentityMode,
  validateMockAuth,
} from '../../apps/web/src/features/formal-shell/contracts';

describe('formal shell identity contract', () => {
  it.each([
    [undefined, 'guest'],
    ['guest', 'guest'],
    ['account', 'account'],
    ['admin', 'guest'],
    [['account'], 'guest'],
  ] as const)('normalizes %j to %s', (value, expected) => {
    expect(parseIdentityMode(value)).toBe(expected);
  });
});

describe('local simulated authentication', () => {
  it('accepts a valid email and demonstration code', () => {
    expect(
      validateMockAuth({
        intent: 'login',
        channel: 'email',
        method: 'code',
        identifier: 'demo@wildforce.local',
        secret: '246810',
      }),
    ).toEqual({ ok: true });
  });

  it('accepts a valid phone and six-character password', () => {
    expect(
      validateMockAuth({
        intent: 'login',
        channel: 'phone',
        method: 'password',
        identifier: '13800138000',
        secret: 'wild66',
      }),
    ).toEqual({ ok: true });
  });

  it('returns field errors for invalid email and code', () => {
    expect(
      validateMockAuth({
        intent: 'login',
        channel: 'email',
        method: 'code',
        identifier: 'not-an-email',
        secret: '123456',
      }),
    ).toEqual({
      ok: false,
      errors: {
        identifier: '请输入有效的邮箱地址',
        secret: '请输入演示验证码 246810',
      },
    });
  });

  it('rejects a short password', () => {
    expect(
      validateMockAuth({
        intent: 'login',
        channel: 'phone',
        method: 'password',
        identifier: '13800138000',
        secret: '12345',
      }),
    ).toEqual({
      ok: false,
      errors: { secret: '密码至少需要 6 个字符' },
    });
  });

  it('limits registration to the approved whitelist', () => {
    expect(
      validateMockAuth({
        intent: 'register',
        channel: 'email',
        method: 'password',
        identifier: 'new@example.com',
        secret: '123456',
      }),
    ).toEqual({
      ok: false,
      errors: {
        identifier: '该账号尚未获得内测资格，请联系管理员',
      },
    });
  });
});
