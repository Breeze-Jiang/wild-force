import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const scriptPath = path.join(repositoryRoot, 'scripts', 'verify-production-access-readiness.mjs');

function runWith(envOverrides: Record<string, string | undefined>) {
  const env = { ...process.env };
  for (const [key, value] of Object.entries(envOverrides)) {
    if (value === undefined) delete env[key];
    else env[key] = value;
  }
  const result = spawnSync(process.execPath, [scriptPath], {
    cwd: repositoryRoot,
    env,
    encoding: 'utf8',
  });
  return {
    status: result.status,
    output: `${result.stdout ?? ''}${result.stderr ?? ''}`,
  };
}

describe('production access readiness guard', () => {
  it('keeps the default local environment explicitly No-Go', () => {
    const result = runWith({
      APP_ENV: undefined,
      DATABASE_URL: undefined,
      BAILIAN_API_KEY: undefined,
      WILD_FORCE_PRODUCTION_ACCESS_APPROVED: undefined,
    });
    expect(result.status).toBe(0);
    expect(result.output).toContain('No-Go');
  });

  it('rejects production credentials until the external-access approval is explicit', () => {
    const result = runWith({
      APP_ENV: 'production',
      DATABASE_URL: 'postgresql://user:password@db.example.com/wild_force',
      BAILIAN_API_KEY: 'live-key-for-test',
      WILD_FORCE_PRODUCTION_ACCESS_APPROVED: undefined,
    });
    expect(result.status).not.toBe(0);
    expect(result.output).toContain('No-Go');
    expect(result.output).not.toContain('live-key-for-test');
    expect(result.output).not.toContain('password');
  });

  it('rejects localhost and test databases even when approval is set', () => {
    const result = runWith({
      APP_ENV: 'production',
      DATABASE_URL: 'postgresql://user:password@localhost/wild_force_adapter_test',
      BAILIAN_API_KEY: 'live-key-for-test',
      WILD_FORCE_PRODUCTION_ACCESS_APPROVED: 'true',
    });
    expect(result.status).not.toBe(0);
    expect(result.output).toContain('localhost');
    expect(result.output).not.toContain('password');
  });

  it('passes a credential-free preflight for explicitly approved non-local placeholders', () => {
    const result = runWith({
      APP_ENV: 'production',
      DATABASE_URL: 'postgresql://user:password@db.example.com/wild_force',
      BAILIAN_API_KEY: 'live-key-for-test',
      WILD_FORCE_PRODUCTION_ACCESS_APPROVED: 'true',
    });
    expect(result.status).toBe(0);
    expect(result.output).toContain('preflight passed');
    expect(result.output).not.toContain('live-key-for-test');
    expect(result.output).not.toContain('password');
  });
});
