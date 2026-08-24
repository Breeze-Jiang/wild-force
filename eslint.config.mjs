import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypeScript from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  {
    settings: {
      next: {
        rootDir: 'apps/web/',
      },
    },
  },
  globalIgnores([
    '**/.next/**',
    '**/.next-mvp/**',
    '.superpowers/**',
    'artifacts/**',
    'coverage/**',
    'docs/**',
    '**/node_modules/**',
    'playwright-report/**',
    'prototypes/**',
    'scripts/**',
    '**/test-results/**',
  ]),
]);
