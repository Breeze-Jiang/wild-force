import {
  healthResponseSchema,
  type HealthResponse,
} from '@wild-force/contracts/health';
import type { RuntimeConfig } from './runtime-config';

export function buildHealthResponse(config: RuntimeConfig): HealthResponse {
  return healthResponseSchema.parse({
    status: 'ok',
    service: 'wild-force-web',
    environment: config.APP_ENV,
    version: config.APP_VERSION,
  });
}
