import { z } from 'zod';

const sha256Schema = z.string().regex(/^sha256:[a-f0-9]{64}$/);
const sourceRevisionSchema = z.string().regex(/^[a-f0-9]{40}$/);
const safeArtifactPathSchema = z
  .string()
  .min(1)
  .max(240)
  .regex(/^(?!\/)(?!.*(?:^|\/)\.\.(?:\/|$))[a-zA-Z0-9._\/-]+$/);

const artifactSchema = z
  .object({
    path: safeArtifactPathSchema,
    sizeBytes: z.number().int().positive(),
    sha256: sha256Schema,
  })
  .strict();

const baseManifestSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,95}$/),
    modelId: z.string().min(1).max(240),
    modelVersion: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/),
    sourceUrl: z
      .string()
      .url()
      .refine((value) => value.startsWith('https://'), 'sourceUrl must use HTTPS'),
    sourceRevision: sourceRevisionSchema,
    license: z.string().min(1).max(120),
    licenseUrl: z
      .string()
      .url()
      .refine((value) => value.startsWith('https://'), 'licenseUrl must use HTTPS'),
    runtime: z.literal('transformers-js'),
    dtype: z.enum(['fp32', 'fp16', 'q4f16', 'q8']),
    maxInputTokens: z.number().int().positive().max(32768),
    artifacts: z.array(artifactSchema).min(1).max(64),
  })
  .strict();

export const localInferenceModelManifestSchema = z.discriminatedUnion('task', [
  baseManifestSchema
    .extend({
      task: z.literal('embedding'),
      dimensions: z.number().int().positive().max(8192),
    })
    .strict(),
  baseManifestSchema
    .extend({
      task: z.literal('rerank'),
    })
    .strict(),
  baseManifestSchema
    .extend({
      task: z.literal('generation'),
    })
    .strict(),
]);

export type LocalInferenceModelManifest = z.infer<
  typeof localInferenceModelManifestSchema
>;

export type LocalInferenceModelCompatibilityTarget = {
  task: LocalInferenceModelManifest['task'];
  modelId: string;
  modelVersion: string;
  dimensions?: number;
};

export type LocalInferenceModelCompatibility =
  | { compatible: true }
  | {
      compatible: false;
      reason:
        | 'TASK_MISMATCH'
        | 'MODEL_ID_MISMATCH'
        | 'MODEL_VERSION_MISMATCH'
        | 'DIMENSIONS_MISMATCH';
    };

export function parseLocalInferenceModelManifest(
  input: unknown,
): LocalInferenceModelManifest {
  const parsed = localInferenceModelManifestSchema.safeParse(input);
  if (!parsed.success) throw new Error('MODEL_MANIFEST_INVALID');
  return parsed.data;
}

export function validateLocalInferenceModelCompatibility(
  manifest: LocalInferenceModelManifest,
  target: LocalInferenceModelCompatibilityTarget,
): LocalInferenceModelCompatibility {
  if (manifest.task !== target.task) {
    return { compatible: false, reason: 'TASK_MISMATCH' };
  }
  if (manifest.modelId !== target.modelId) {
    return { compatible: false, reason: 'MODEL_ID_MISMATCH' };
  }
  if (manifest.modelVersion !== target.modelVersion) {
    return { compatible: false, reason: 'MODEL_VERSION_MISMATCH' };
  }
  if (
    manifest.task === 'embedding' &&
    (target.dimensions === undefined || manifest.dimensions !== target.dimensions)
  ) {
    return { compatible: false, reason: 'DIMENSIONS_MISMATCH' };
  }
  return { compatible: true };
}
