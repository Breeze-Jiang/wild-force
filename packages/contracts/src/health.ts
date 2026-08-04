import { z } from 'zod';

export const healthResponseSchema = z
  .object({
    status: z.literal('ok'),
    service: z.literal('wild-force-web'),
    environment: z.enum(['development', 'test', 'demo', 'production']),
    version: z.string().trim().min(1),
  })
  .strict();

export type HealthResponse = z.infer<typeof healthResponseSchema>;
