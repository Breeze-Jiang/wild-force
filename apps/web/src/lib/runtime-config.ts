import { z } from 'zod';

const runtimeConfigSchema = z.object({
  APP_ENV: z.enum(['development', 'test', 'demo', 'production']),
  APP_VERSION: z.string().trim().min(1),
});

export type RuntimeConfig = z.infer<typeof runtimeConfigSchema>;

export function getRuntimeConfig(env: NodeJS.ProcessEnv): RuntimeConfig {
  return runtimeConfigSchema.parse({
    APP_ENV: env.APP_ENV ?? 'development',
    APP_VERSION: env.APP_VERSION ?? 'local',
  });
}
