import path from 'node:path';
import type { NextConfig } from 'next';

const knowledgeTraceFiles = [
  '../../pnpm-workspace.yaml',
  ...(process.env.APP_ENV === 'test'
    ? ['../../tests/fixtures/knowledge/published/**/*']
    : ['../../content/knowledge/published/**/*']),
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@wild-force/contracts', '@wild-force/ui'],
  outputFileTracingRoot: path.join(import.meta.dirname, '../..'),
  outputFileTracingIncludes: {
    '/api/knowledge/search': knowledgeTraceFiles,
  },
};

export default nextConfig;
