import { buildHealthResponse } from '../../../lib/health';
import { getRuntimeConfig } from '../../../lib/runtime-config';

export const runtime = 'nodejs';

export function GET(): Response {
  return Response.json(buildHealthResponse(getRuntimeConfig(process.env)));
}
