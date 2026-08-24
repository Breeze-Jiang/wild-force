import { describe, expect, it } from 'vitest';
import { resolveGuestQuotaCookie } from './guest-quota-cookie';

const secret = 'a-local-secret-that-is-long-enough';
const now = new Date('2026-08-12T12:00:00.000Z');

describe('guest quota cookie', () => {
  it('issues a signed one-hour HttpOnly cookie without request fingerprints', () => {
    const result = resolveGuestQuotaCookie(new Headers(), {
      secret,
      now: () => now,
      randomBytes: () => Uint8Array.from({ length: 16 }, (_, index) => index + 1),
      production: false,
    });

    expect(result.bucketId).toMatch(/^guest:[A-Za-z0-9_-]{22}$/);
    expect(result.setCookie).toContain('wf_guest_quota=v1.');
    expect(result.setCookie).toContain('HttpOnly');
    expect(result.setCookie).toContain('SameSite=Lax');
    expect(result.setCookie).toContain('Path=/api/chat');
    expect(result.setCookie).toContain('Max-Age=3600');
    expect(result.setCookie).not.toContain('Secure');
    expect(result.setCookie).not.toContain('User-Agent');
  });

  it('reuses a valid cookie and replaces tampered or expired values', () => {
    const issued = resolveGuestQuotaCookie(new Headers(), {
      secret,
      now: () => now,
      randomBytes: () => new Uint8Array(16).fill(7),
      production: true,
    });
    const cookieValue = issued.setCookie?.match(/^wf_guest_quota=([^;]+)/)?.[1];
    expect(cookieValue).toBeTruthy();

    const reused = resolveGuestQuotaCookie(
      new Headers({ cookie: `other=1; wf_guest_quota=${cookieValue}` }),
      { secret, now: () => new Date(now.getTime() + 3_599_000), production: true },
    );
    expect(reused).toEqual({ bucketId: issued.bucketId });

    const tampered = resolveGuestQuotaCookie(
      new Headers({ cookie: `wf_guest_quota=${cookieValue}x` }),
      {
        secret,
        now: () => now,
        randomBytes: () => new Uint8Array(16).fill(8),
        production: true,
      },
    );
    expect(tampered.bucketId).not.toBe(issued.bucketId);
    expect(tampered.setCookie).toContain('Secure');

    const expired = resolveGuestQuotaCookie(
      new Headers({ cookie: `wf_guest_quota=${cookieValue}` }),
      {
        secret,
        now: () => new Date(now.getTime() + 3_601_000),
        randomBytes: () => new Uint8Array(16).fill(9),
        production: false,
      },
    );
    expect(expired.bucketId).not.toBe(issued.bucketId);
    expect(expired.setCookie).toBeTruthy();
  });

  it('rejects unsafe secrets before issuing an identifier', () => {
    expect(() =>
      resolveGuestQuotaCookie(new Headers(), {
        secret: 'short',
        now: () => now,
        production: false,
      }),
    ).toThrow('guest quota cookie secret is invalid');
  });
});
