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
  experimental: {
    // Keep production builds reliable on low-memory Windows machines and CI.
    cpus: 2,
  },
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  transpilePackages: ['@wild-force/contracts', '@wild-force/ui'],
  outputFileTracingRoot: path.join(import.meta.dirname, '../..'),
  outputFileTracingIncludes: {
    '/api/knowledge/search': knowledgeTraceFiles,
  },
};

export default nextConfig;
