import { createHmac, randomBytes as nodeRandomBytes, timingSafeEqual } from 'node:crypto';

const COOKIE_NAME = 'wf_guest_quota';
const VERSION = 'v1';
const MAX_AGE_SECONDS = 60 * 60;
const MAX_FUTURE_SKEW_SECONDS = 60;
const IDENTIFIER_PATTERN = /^[A-Za-z0-9_-]{22}$/;
const SIGNATURE_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export type GuestQuotaCookieOptions = {
  secret: string;
  now?: () => Date;
  randomBytes?: () => Uint8Array;
  production: boolean;
};

export type GuestQuotaCookieResolution = {
  bucketId: string;
  setCookie?: string;
};

function assertSecret(secret: string): void {
  if (
    typeof secret !== 'string' ||
    secret.length < 16 ||
    secret.trim() !== secret ||
    secret.includes('<') ||
    secret.includes('>') ||
    secret.includes('CHANGE_ME')
  ) {
    throw new Error('guest quota cookie secret is invalid');
  }
}

function sign(secret: string, value: string): string {
  return createHmac('sha256', secret).update(value).digest('base64url');
}

function equalSignatures(left: string, right: string): boolean {
  if (!SIGNATURE_PATTERN.test(left) || !SIGNATURE_PATTERN.test(right)) return false;
  const leftBuffer = Buffer.from(left, 'base64url');
  const rightBuffer = Buffer.from(right, 'base64url');
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function readCookie(headers: Headers): string | null {
  const raw = headers.get('cookie');
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== COOKIE_NAME) continue;
    return part.slice(separator + 1).trim();
  }
  return null;
}

function parseValidCookie(
  value: string | null,
  secret: string,
  nowSeconds: number,
): string | null {
  if (!value || value.length > 160) return null;
  const parts = value.split('.');
  if (parts.length !== 4) return null;
  const [version, identifier, issuedAtRaw, signature] = parts as [string, string, string, string];
  if (
    version !== VERSION ||
    !IDENTIFIER_PATTERN.test(identifier ?? '') ||
    !/^\d{10}$/.test(issuedAtRaw ?? '') ||
    !SIGNATURE_PATTERN.test(signature ?? '')
  ) {
    return null;
  }
  const issuedAt = Number(issuedAtRaw);
  if (
    !Number.isSafeInteger(issuedAt) ||
    issuedAt > nowSeconds + MAX_FUTURE_SKEW_SECONDS ||
    nowSeconds - issuedAt > MAX_AGE_SECONDS
  ) {
    return null;
  }
  const signedValue = `${version}.${identifier}.${issuedAtRaw}`;
  return equalSignatures(signature, sign(secret, signedValue)) ? identifier : null;
}

function issueCookie(
  secret: string,
  nowSeconds: number,
  bytesFactory: () => Uint8Array,
  production: boolean,
): GuestQuotaCookieResolution {
  const bytes = bytesFactory();
  if (!(bytes instanceof Uint8Array) || bytes.byteLength !== 16) {
    throw new Error('guest quota random source must return 16 bytes');
  }
  const identifier = Buffer.from(bytes).toString('base64url');
  const unsigned = `${VERSION}.${identifier}.${nowSeconds}`;
  const value = `${unsigned}.${sign(secret, unsigned)}`;
  const attributes = [
    `${COOKIE_NAME}=${value}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/api/chat',
    `Max-Age=${MAX_AGE_SECONDS}`,
  ];
  if (production) attributes.push('Secure');
  return { bucketId: `guest:${identifier}`, setCookie: attributes.join('; ') };
}

export function resolveGuestQuotaCookie(
  headers: Headers,
  options: GuestQuotaCookieOptions,
): GuestQuotaCookieResolution {
  if (!(headers instanceof Headers)) throw new TypeError('guest quota headers are invalid');
  assertSecret(options.secret);
  const now = (options.now ?? (() => new Date()))();
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    throw new Error('guest quota clock is invalid');
  }
  const nowSeconds = Math.floor(now.getTime() / 1000);
  const existing = parseValidCookie(readCookie(headers), options.secret, nowSeconds);
  if (existing) return { bucketId: `guest:${existing}` };
  return issueCookie(
    options.secret,
    nowSeconds,
    options.randomBytes ?? (() => nodeRandomBytes(16)),
    options.production,
  );
}
