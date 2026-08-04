import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from './health';

describe('healthResponseSchema', () => {
  it('accepts the exact public health shape', () => {
    expect(
      healthResponseSchema.parse({
        status: 'ok',
        service: 'wild-force-web',
        environment: 'test',
        version: 'foundation',
      }),
    ).toEqual({
      status: 'ok',
      service: 'wild-force-web',
      environment: 'test',
      version: 'foundation',
    });
  });

  it('rejects unknown fields', () => {
    expect(
      healthResponseSchema.safeParse({
        status: 'ok',
        service: 'wild-force-web',
        environment: 'test',
        version: 'foundation',
        secret: 'must-not-leak',
      }).success,
    ).toBe(false);
  });
});
