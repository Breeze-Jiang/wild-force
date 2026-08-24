import { describe, expect, it } from 'vitest';
import {
  buildDatabaseRuntimePreflight,
  parseDatabaseRuntimeConfig,
  redactDatabaseUrl,
} from './runtime';

describe('database runtime boundary', () => {
  it('fails closed when no database URL is configured', () => {
    expect(parseDatabaseRuntimeConfig({})).toEqual({ status: 'disabled', reason: 'missing-url' });
  });

  it('recognizes placeholders without parsing or exposing credentials', () => {
    expect(
      parseDatabaseRuntimeConfig({ DATABASE_URL: 'postgresql://<user>:<password>@<host>/wild_force' }),
    ).toEqual({ status: 'disabled', reason: 'placeholder-url' });
    expect(redactDatabaseUrl('postgresql://user:secret@example.com/wild_force')).toBe(
      'postgresql://%3Credacted%3E:%3Credacted%3E@example.com/wild_force',
    );
  });

  it('validates supported connection settings and returns only safe preflight data', () => {
    const env = {
      DATABASE_URL: 'postgresql://wf_user:secret@db.internal/wild_force',
      DATABASE_SSL_MODE: 'require',
      DATABASE_POOL_MAX: '12',
    };
    expect(parseDatabaseRuntimeConfig(env)).toMatchObject({
      status: 'ready',
      sslMode: 'require',
      poolMax: 12,
    });
    expect(buildDatabaseRuntimePreflight(env)).toEqual({
      status: 'ready',
      sslMode: 'require',
      poolMax: 12,
      host: 'db.internal',
      database: 'wild_force',
    });
  });

  it('rejects unsafe protocols and out-of-range pools', () => {
    expect(() => parseDatabaseRuntimeConfig({ DATABASE_URL: 'http://user:secret@example.com/wild_force' })).toThrow(
      'DATABASE_URL must use the postgresql:// protocol',
    );
    expect(() =>
      parseDatabaseRuntimeConfig({
        DATABASE_URL: 'postgresql://user:secret@example.com/wild_force',
        DATABASE_POOL_MAX: '51',
      }),
    ).toThrow('DATABASE_POOL_MAX must be an integer from 1 to 50');
  });
});
