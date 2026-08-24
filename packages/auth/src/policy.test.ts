import { describe, expect, it } from 'vitest';
import {
  evaluateAllowlist,
  evaluateQuota,
  isSessionActive,
  type QuotaWindow,
  type SessionPolicy,
} from './policy';

describe('provider-neutral auth policy', () => {
  it('normalizes email and phone identifiers before allowlist decisions', () => {
    expect(
      evaluateAllowlist({ identifier: ' Demo@WildForce.Local ', allowlistedIdentifiers: ['demo@wildforce.local'] }),
    ).toEqual({ status: 'allowed', normalizedIdentifier: 'demo@wildforce.local' });
    expect(
      evaluateAllowlist({ identifier: '138 0013 8000', allowlistedIdentifiers: ['13800138000'] }),
    ).toEqual({ status: 'allowed', normalizedIdentifier: '13800138000' });
  });

  it('fails closed for malformed or non-whitelisted identifiers', () => {
    expect(evaluateAllowlist({ identifier: 'not-an-identifier', allowlistedIdentifiers: ['not-an-identifier'] })).toEqual({
      status: 'rejected',
      reason: 'malformed',
    });
    expect(evaluateAllowlist({ identifier: 'new@wildforce.local', allowlistedIdentifiers: ['demo@wildforce.local'] })).toEqual({
      status: 'rejected',
      reason: 'not-whitelisted',
      normalizedIdentifier: 'new@wildforce.local',
    });
    expect(evaluateAllowlist({ identifier: '11000000000', allowlistedIdentifiers: ['11000000000'] })).toEqual({
      status: 'rejected',
      reason: 'malformed',
    });
  });

  it('accepts active sessions only within idle and absolute limits', () => {
    const policy: SessionPolicy = { idleDays: 7, absoluteDays: 30 };
    const now = new Date('2026-08-10T00:00:00.000Z');
    expect(
      isSessionActive(
        {
          issuedAt: '2026-08-01T00:00:00.000Z',
          lastSeenAt: '2026-08-09T00:00:00.000Z',
          revokedAt: null,
        },
        now,
        policy,
      ),
    ).toBe(true);
    expect(
      isSessionActive(
        {
          issuedAt: '2026-07-01T00:00:00.000Z',
          lastSeenAt: '2026-08-09T00:00:00.000Z',
          revokedAt: null,
        },
        now,
        policy,
      ),
    ).toBe(false);
    expect(
      isSessionActive(
        {
          issuedAt: '2026-08-01T00:00:00.000Z',
          lastSeenAt: '2026-08-09T00:00:00.000Z',
          revokedAt: '2026-08-09T12:00:00.000Z',
        },
        now,
        policy,
      ),
    ).toBe(false);
    expect(
      isSessionActive(
        {
          issuedAt: '2026-08-01T00:00:00.000Z',
          lastSeenAt: 'invalid',
          revokedAt: null,
        },
        now,
        policy,
      ),
    ).toBe(false);
    expect(
      isSessionActive(
        {
          issuedAt: '2026-08-01T00:00:00.000Z',
          lastSeenAt: '2026-08-02T00:00:00.000Z',
          revokedAt: null,
        },
        now,
        policy,
      ),
    ).toBe(false);
  });

  it('counts each idempotency key once and reports reset time', () => {
    const window: QuotaWindow = {
      subject: 'guest',
      limit: 2,
      used: 1,
      resetAt: '2026-08-10T01:00:00.000Z',
      seenIdempotencyKeys: new Set(['first']),
    };
    expect(evaluateQuota(window, 'first').decision).toEqual({
      status: 'allowed',
      counted: false,
      remaining: 1,
      resetAt: window.resetAt,
    });
    expect(evaluateQuota(window, ' first ').decision).toEqual({
      status: 'allowed',
      counted: false,
      remaining: 1,
      resetAt: window.resetAt,
    });

    const counted = evaluateQuota(window, ' second ');
    expect(counted.decision).toEqual({
      status: 'allowed',
      counted: true,
      remaining: 0,
      resetAt: window.resetAt,
    });
    expect(counted.nextWindow.used).toBe(2);
    expect(counted.nextWindow.seenIdempotencyKeys).toEqual(new Set(['first', 'second']));
    expect(evaluateQuota(counted.nextWindow, 'second').decision).toEqual({
      status: 'allowed',
      counted: false,
      remaining: 0,
      resetAt: window.resetAt,
    });
    expect(evaluateQuota(counted.nextWindow, 'new').decision).toEqual({
      status: 'blocked',
      counted: false,
      remaining: 0,
      resetAt: window.resetAt,
    });
    (counted.nextWindow.seenIdempotencyKeys as Set<string>).add('local-only-mutation');
    expect(window.seenIdempotencyKeys).toEqual(new Set(['first']));
    expect(() =>
      evaluateQuota(
        { ...window, limit: 0, used: 0, seenIdempotencyKeys: new Set(['impossible']) },
        'impossible',
      ),
    ).toThrow('seen idempotency keys cannot exceed quota usage');
    expect(() => evaluateQuota({ ...window, resetAt: 'invalid' }, 'new')).toThrow('quota resetAt must be a valid timestamp');
    expect(() => evaluateQuota({ ...window, subject: 'other' as 'guest' }, 'new')).toThrow('quota subject is invalid');
  });
});
