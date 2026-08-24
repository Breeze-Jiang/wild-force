import { describe, expect, it } from 'vitest';
import {
  parseLocalInferenceModelManifest,
  validateLocalInferenceModelCompatibility,
} from '../../apps/web/src/features/local-inference/index';

const embeddingManifest = {
  schemaVersion: 1,
  id: 'local-embedding-fixture',
  task: 'embedding',
  modelId: 'organization/model-name',
  modelVersion: '2026-08-10.1',
  sourceUrl: 'https://huggingface.co/organization/model-name',
  sourceRevision: '0123456789abcdef0123456789abcdef01234567',
  license: 'apache-2.0',
  licenseUrl: 'https://www.apache.org/licenses/LICENSE-2.0',
  runtime: 'transformers-js',
  dtype: 'fp32',
  dimensions: 768,
  maxInputTokens: 512,
  artifacts: [
    {
      path: 'onnx/model.onnx',
      sizeBytes: 1024,
      sha256: `sha256:${'a'.repeat(64)}`,
    },
  ],
};

describe('local inference model manifest', () => {
  it('accepts an immutable, licensed embedding model manifest', () => {
    expect(parseLocalInferenceModelManifest(embeddingManifest)).toEqual(embeddingManifest);
  });

  it('rejects mutable revisions, unsafe paths and unknown fields', () => {
    expect(() =>
      parseLocalInferenceModelManifest({ ...embeddingManifest, sourceRevision: 'main' }),
    ).toThrow('MODEL_MANIFEST_INVALID');
    expect(() =>
      parseLocalInferenceModelManifest({
        ...embeddingManifest,
        artifacts: [{ ...embeddingManifest.artifacts[0], path: '../model.onnx' }],
      }),
    ).toThrow('MODEL_MANIFEST_INVALID');
    expect(() =>
      parseLocalInferenceModelManifest({ ...embeddingManifest, approved: true }),
    ).toThrow('MODEL_MANIFEST_INVALID');
  });

  it('requires embedding dimensions and keeps index compatibility explicit', () => {
    expect(() =>
      parseLocalInferenceModelManifest({ ...embeddingManifest, dimensions: undefined }),
    ).toThrow('MODEL_MANIFEST_INVALID');

    const manifest = parseLocalInferenceModelManifest(embeddingManifest);
    expect(
      validateLocalInferenceModelCompatibility(manifest, {
        task: 'embedding',
        dimensions: 768,
        modelId: 'organization/model-name',
        modelVersion: '2026-08-10.1',
      }),
    ).toEqual({ compatible: true });
    expect(
      validateLocalInferenceModelCompatibility(manifest, {
        task: 'embedding',
        dimensions: 1536,
        modelId: 'organization/model-name',
        modelVersion: '2026-08-10.1',
      }),
    ).toEqual({ compatible: false, reason: 'DIMENSIONS_MISMATCH' });
  });
});
