import { evaluateQuota, type QuotaWindow, type QuotaDecision } from '@wild-force/auth/policy';
import type { IdentityMode } from './contracts';

const DEMO_LIMITS: Record<IdentityMode, number> = { guest: 10, account: 50 };
const DEMO_WINDOW_MS: Record<IdentityMode, number> = {
  guest: 60 * 60 * 1000,
  account: 24 * 60 * 60 * 1000,
};

export type DemoQuotaStatus = {
  identity: IdentityMode;
  limit: number;
  used: number;
  remaining: number;
  resetAt: string;
};

export type DemoQuotaResult = {
  decision: QuotaDecision;
  status: DemoQuotaStatus;
};

const windows = new Map<IdentityMode, QuotaWindow>();

function parseNow(value: string | undefined) {
  const timestamp = value ?? new Date().toISOString();
  const milliseconds = Date.parse(timestamp);
  if (!Number.isFinite(milliseconds)) throw new Error('demo quota now must be a valid timestamp');
  return { timestamp: new Date(milliseconds).toISOString(), milliseconds };
}

function windowFor(identity: IdentityMode, now: { timestamp: string; milliseconds: number }) {
  const existing = windows.get(identity);
  if (existing && Date.parse(existing.resetAt) > now.milliseconds) return existing;
  const next: QuotaWindow = {
    subject: identity,
    limit: DEMO_LIMITS[identity],
    used: 0,
    resetAt: new Date(now.milliseconds + DEMO_WINDOW_MS[identity]).toISOString(),
    seenIdempotencyKeys: new Set(),
  };
  windows.set(identity, next);
  return next;
}

function statusFrom(identity: IdentityMode, window: QuotaWindow): DemoQuotaStatus {
  return {
    identity,
    limit: window.limit,
    used: window.used,
    remaining: Math.max(window.limit - window.used, 0),
    resetAt: window.resetAt,
  };
}

export function consumeDemoQuota(input: {
  identity: IdentityMode;
  idempotencyKey: string;
  now?: string;
}): DemoQuotaResult {
  const now = parseNow(input.now);
  const current = windowFor(input.identity, now);
  const evaluation = evaluateQuota(current, input.idempotencyKey);
  windows.set(input.identity, evaluation.nextWindow);
  return {
    decision: evaluation.decision,
    status: statusFrom(input.identity, evaluation.nextWindow),
  };
}

export function getDemoQuotaStatus(input: {
  identity: IdentityMode;
  now?: string;
}): DemoQuotaStatus {
  const now = parseNow(input.now);
  return statusFrom(input.identity, windowFor(input.identity, now));
}

export function resetDemoQuotaForTest() {
  windows.clear();
}
