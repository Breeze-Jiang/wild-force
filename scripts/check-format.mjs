import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
const roots = ['apps', 'packages', 'scripts', 'tests'];
const rootFiles = [
  '.node-version',
  'AGENTS.md',
  'ARCHITECTURE.md',
  'DESIGN.md',
  'eslint.config.mjs',
  'package.json',
  'playwright.config.ts',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'PRD.md',
  'PROJECT_STATUS.md',
  'tsconfig.base.json',
  'vitest.config.ts',
  'vitest.integration.config.ts',
];
const extensions = new Set([
  '.cjs',
  '.css',
  '.js',
  '.json',
  '.md',
  '.mjs',
  '.ts',
  '.tsx',
  '.yaml',
  '.yml',
]);
const ignoredDirectories = new Set([
  '.next',
  '.next-mvp',
  'coverage',
  'node_modules',
  'playwright-report',
  'test-results',
]);

async function collect(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory() && !ignoredDirectories.has(entry.name)) {
      files.push(...(await collect(entryPath)));
    } else if (entry.isFile() && extensions.has(path.extname(entry.name))) {
      files.push(entryPath);
    }
  }

  return files;
}

const files = rootFiles.map((file) => path.join(repositoryRoot, file));
for (const root of roots) {
  files.push(...(await collect(path.join(repositoryRoot, root))));
}

files.sort();
for (const file of files) {
  const source = await readFile(file, 'utf8');
  const relativePath = path.relative(repositoryRoot, file);
  assert.match(source, /\r?\n$/, `${relativePath} must end with a newline`);
  source.split(/\r?\n/).forEach((line, index) => {
    assert.doesNotMatch(
      line,
      /[ \t]+$/,
      `${relativePath}:${index + 1} has trailing whitespace`,
    );
  });
}

console.log(`✓ checked formatting boundaries for ${files.length} files`);
