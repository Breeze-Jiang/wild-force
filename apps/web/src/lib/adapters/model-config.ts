export type ModelEnvironment = 'development' | 'test' | 'demo' | 'production';
export type ModelProvider = 'bailian' | 'openai' | 'custom';

export type ModelConfig = {
  id: string;
  label: string;
  provider: ModelProvider;
  environment: ModelEnvironment;
  baseUrl: string;
  model: string;
  apiKey: string | null;
  available: boolean;
};

export type PublicModelConfig = Pick<ModelConfig, 'id' | 'label' | 'provider' | 'model'>;

const DEFAULT_BASE_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';
const DEFAULT_MODEL = 'qwen3.7-plus';
const OPENAI_BASE_URL = 'https://api.openai.com/v1/chat/completions';
const OPENAI_MODEL = 'gpt-4o-mini';

function environmentOf(value: string | undefined): ModelEnvironment {
  return value === 'test' || value === 'demo' || value === 'production' ? value : 'development';
}

function configured(env: NodeJS.ProcessEnv, base: string, fallbackUrl: string, fallbackModel: string) {
  return {
    baseUrl: env[`${base}_BASE_URL`]?.trim() || fallbackUrl,
    model: env[`${base}_MODEL`]?.trim() || fallbackModel,
    apiKey: env[`${base}_API_KEY`]?.trim() || null,
  };
}

export function getModelCatalog(env: NodeJS.ProcessEnv): ModelConfig[] {
  const environment = environmentOf(env.APP_ENV);
  const entries: ModelConfig[] = [
    { id: 'bailian-default', label: '通义千问（百炼）', provider: 'bailian', environment, ...configured(env, 'BAILIAN', DEFAULT_BASE_URL, DEFAULT_MODEL), available: false },
    { id: 'openai-default', label: 'OpenAI', provider: 'openai', environment, ...configured(env, 'OPENAI', OPENAI_BASE_URL, OPENAI_MODEL), available: false },
    { id: 'custom-default', label: env.CUSTOM_MODEL_LABEL?.trim() || '自定义兼容模型', provider: 'custom', environment, ...configured(env, 'CUSTOM_MODEL', '', ''), available: false },
  ];
  return entries.map((entry) => ({ ...entry, available: environment === 'test' || (environment !== 'demo' && Boolean(entry.apiKey && entry.baseUrl && entry.model)) }));
}

export function getPublicModelCatalog(env: NodeJS.ProcessEnv): PublicModelConfig[] {
  return getModelCatalog(env).filter((item) => item.available).map(({ id, label, provider, model }) => ({ id, label, provider, model }));
}

export function getModelConfig(env: NodeJS.ProcessEnv, modelId?: string): ModelConfig {
  const catalog = getModelCatalog(env);
  const selected = modelId ? catalog.find((item) => item.id === modelId) : catalog.find((item) => item.available) ?? catalog[0];
  if (!selected) throw new Error('MODEL_UNAVAILABLE');
  if (modelId && !selected.available) throw new Error('MODEL_UNAVAILABLE');
  return selected;
}

export { DEFAULT_BASE_URL, DEFAULT_MODEL };
