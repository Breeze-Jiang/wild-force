import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from '@wild-force/contracts/health';
import { buildHealthResponse } from '../../apps/web/src/lib/health';
import { getRuntimeConfig } from '../../apps/web/src/lib/runtime-config';

describe('health response integration', () => {
  it('parses environment before creating a public response', () => {
    const config = getRuntimeConfig({
      APP_ENV: 'test',
      APP_VERSION: 'foundation',
    });
    const response = buildHealthResponse(config);

    expect(healthResponseSchema.parse(response)).toEqual({
      status: 'ok',
      service: 'wild-force-web',
      environment: 'test',
      version: 'foundation',
    });
  });

  it('rejects an unapproved environment', () => {
    expect(() =>
      getRuntimeConfig({ APP_ENV: 'preview', APP_VERSION: 'foundation' }),
    ).toThrow();
  });

  it('rejects an empty application version', () => {
    expect(() =>
      getRuntimeConfig({ APP_ENV: 'test', APP_VERSION: '   ' }),
    ).toThrow();
  });
});
