import { z } from 'zod';

export const localInferenceErrorCodeSchema = z.enum([
  'LOCAL_INFERENCE_DISABLED',
  'WORKER_UNAVAILABLE',
  'WEBGPU_UNAVAILABLE',
  'MODEL_LOAD_FAILED',
  'WARMUP_FAILED',
  'TASK_FAILED',
  'TASK_STOPPED',
  'PROTOCOL_INVALID',
]);

export type LocalInferenceErrorCode = z.infer<
  typeof localInferenceErrorCodeSchema
>;

export type LocalInferenceCapability =
  | { eligible: true; reason: 'READY' }
  | { eligible: false; reason: LocalInferenceErrorCode };

const lifecycleIdSchema = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]{0,63}$/);

const progressEventSchema = z
  .object({
    type: z.literal('progress'),
    lifecycleId: lifecycleIdSchema,
    stage: z.enum(['loading', 'warming']),
    completed: z.number().finite().nonnegative(),
    total: z.number().finite().positive().optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.total !== undefined && value.completed > value.total) {
      context.addIssue({
        code: 'custom',
        message: 'completed cannot exceed total',
        path: ['completed'],
      });
    }
  });

export const localInferenceEventSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('capability'),
      lifecycleId: lifecycleIdSchema,
      eligible: z.boolean(),
      reason: z.union([z.literal('READY'), localInferenceErrorCodeSchema]),
    })
    .strict(),
  progressEventSchema,
  z
    .object({
      type: z.literal('ready'),
      lifecycleId: lifecycleIdSchema,
      modelId: z.string().min(1).max(160),
      modelVersion: z.string().min(1).max(160),
      device: z.enum(['webgpu', 'cpu']),
    })
    .strict(),
  z
    .object({
      type: z.literal('stopped'),
      lifecycleId: lifecycleIdSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal('error'),
      lifecycleId: lifecycleIdSchema,
      code: localInferenceErrorCodeSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal('disposed'),
      lifecycleId: lifecycleIdSchema,
    })
    .strict(),
]);

export type LocalInferenceEvent = z.infer<typeof localInferenceEventSchema>;

export function parseLocalInferenceEvent(input: unknown): LocalInferenceEvent {
  const parsed = localInferenceEventSchema.safeParse(input);
  if (!parsed.success) throw new Error('PROTOCOL_INVALID');
  return parsed.data;
}

export function evaluateLocalInferenceCapability(input: {
  enabled?: boolean;
  workerAvailable: boolean;
  webgpuAvailable: boolean;
}): LocalInferenceCapability {
  if (input.enabled !== true) {
    return { eligible: false, reason: 'LOCAL_INFERENCE_DISABLED' };
  }
  if (!input.workerAvailable) {
    return { eligible: false, reason: 'WORKER_UNAVAILABLE' };
  }
  if (!input.webgpuAvailable) {
    return { eligible: false, reason: 'WEBGPU_UNAVAILABLE' };
  }
  return { eligible: true, reason: 'READY' };
}
