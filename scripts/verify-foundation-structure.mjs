import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);

async function collectSourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    if (
      entry.isDirectory() &&
      !['.next', 'node_modules', 'test-results'].includes(entry.name)
    ) {
      files.push(...(await collectSourceFiles(entryPath)));
    } else if (/\.(?:cjs|css|cts|js|jsx|mjs|mts|ts|tsx)$/.test(entry.name)) {
      files.push(entryPath);
    }
  }

  return files;
}

function moduleSpecifiers(source) {
  const specifiers = [];
  const pattern =
    /(?:\bfrom\s*|\bimport\s*(?:\(\s*)?|\brequire\s*\(\s*|@import\s+)(['"])([^'"]+)\1/g;
  for (const match of source.matchAll(pattern)) specifiers.push(match[2]);
  return specifiers;
}

assert.deepEqual(
  moduleSpecifiers("export { example } from 'prototypes/example';"),
  ['prototypes/example'],
  'module specifier parsing must include re-exports',
);

const required = [
  '.node-version',
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'tsconfig.base.json',
  'apps/web/package.json',
  'packages/contracts/package.json',
  'packages/knowledge/package.json',
  'packages/ui/package.json',
];

for (const filePath of required) {
  await assert.doesNotReject(
    () => readFile(path.join(repositoryRoot, filePath), 'utf8'),
    `Missing ${filePath}`,
  );
}

const rootPackage = JSON.parse(
  await readFile(path.join(repositoryRoot, 'package.json'), 'utf8'),
);
assert.equal(rootPackage.packageManager, 'pnpm@11.20.0');
assert.equal(rootPackage.engines.node, '24.15.0');
assert.equal(
  rootPackage.devDependencies['@wild-force/contracts'],
  'workspace:*',
);
assert.equal(rootPackage.devDependencies.eslint, '9.39.5');
assert.equal(rootPackage.devDependencies.typescript, '6.0.3');
for (const scriptName of ['dev', 'typecheck', 'build', 'verify']) {
  assert.match(
    rootPackage.scripts[scriptName],
    /^corepack pnpm\b/,
    `${scriptName} must resolve the project-pinned pnpm through Corepack`,
  );
}
assert.equal(
  (await readFile(path.join(repositoryRoot, '.node-version'), 'utf8')).trim(),
  '24.15.0',
);

const workspaces = await readFile(
  path.join(repositoryRoot, 'pnpm-workspace.yaml'),
  'utf8',
);
assert.match(workspaces, /apps\/\*/);
assert.match(workspaces, /packages\/\*/);
assert.match(workspaces, /saveExact: true/);
assert.match(workspaces, /strictPeerDependencies: true/);
assert.match(workspaces, /autoInstallPeers: false/);
assert.match(workspaces, /allowBuilds:[\s\S]*?\r?\n\s+sharp: true/);

const webPackage = JSON.parse(
  await readFile(path.join(repositoryRoot, 'apps/web/package.json'), 'utf8'),
);
const contractsPackage = JSON.parse(
  await readFile(
    path.join(repositoryRoot, 'packages/contracts/package.json'),
    'utf8',
  ),
);
const knowledgePackage = JSON.parse(
  await readFile(
    path.join(repositoryRoot, 'packages/knowledge/package.json'),
    'utf8',
  ),
);
assert.equal(webPackage.devDependencies.typescript, '6.0.3');
assert.equal(webPackage.dependencies.next, '16.2.12');
assert.equal(webPackage.dependencies.react, '19.2.8');
assert.equal(webPackage.dependencies['react-dom'], '19.2.8');
assert.equal(contractsPackage.devDependencies.typescript, '6.0.3');
assert.equal(
  knowledgePackage.dependencies['@wild-force/contracts'],
  'workspace:*',
);
assert.equal(knowledgePackage.devDependencies.typescript, '6.0.3');

const lockfile = await readFile(
  path.join(repositoryRoot, 'pnpm-lock.yaml'),
  'utf8',
);
assert.match(lockfile, /lockfileVersion: '9\.0'/);
assert.match(lockfile, /autoInstallPeers: false/);
assert.match(lockfile, /specifier: 9\.39\.5/);
assert.match(lockfile, /specifier: 6\.0\.3/);
assert.match(lockfile, /specifier: 16\.2\.12/);
assert.match(lockfile, /specifier: 19\.2\.8/);
assert.match(lockfile, /sharp@0\.34\.5:/);
assert.match(
  lockfile,
  /sha512-Ou9I5Ft9WNcCbXrU9cMgPBcCK8LiwLqcbywW3t4oDV37n1pzpuNLsYiAV8eODnjbtQlSDwZ2cUEeQz4E54Hltg==/,
);

const formalSourceFiles = [
  ...(await collectSourceFiles(path.join(repositoryRoot, 'apps'))),
  ...(await collectSourceFiles(path.join(repositoryRoot, 'packages'))),
];

for (const sourcePath of formalSourceFiles) {
  const source = await readFile(sourcePath, 'utf8');
  const relativePath = path.relative(repositoryRoot, sourcePath);
  for (const specifier of moduleSpecifiers(source)) {
    assert.equal(
      specifier.replaceAll('\\', '/').split('/').includes('prototypes'),
      false,
      `${relativePath} must not import prototypes`,
    );
  }
}

const knowledgeSourceFiles = await collectSourceFiles(
  path.join(repositoryRoot, 'packages', 'knowledge', 'src'),
);
const forbiddenKnowledgePackages = new Set([
  '@types/pg',
  'drizzle-kit',
  'drizzle-orm',
  'pg',
  'pg-boss',
  'pgvector',
]);

function knowledgeImportIsForbidden(specifier) {
  const normalized = specifier.replaceAll('\\', '/');
  const pathSegments = normalized
    .split('/')
    .filter((segment) => segment && segment !== '.' && segment !== '..');
  return (
    normalized === 'next' ||
    normalized.startsWith('next/') ||
    pathSegments.includes('apps') ||
    pathSegments.includes('db') ||
    normalized === '@wild-force/web' ||
    normalized.startsWith('@wild-force/web/') ||
    normalized === '@wild-force/db' ||
    normalized.startsWith('@wild-force/db/') ||
    forbiddenKnowledgePackages.has(normalized)
  );
}

for (const forbiddenExample of [
  'next/server',
  '../../../apps/web/source',
  '../db/client',
  '@wild-force/db',
  'drizzle-orm',
  'pg',
]) {
  assert.equal(
    knowledgeImportIsForbidden(forbiddenExample),
    true,
    `${forbiddenExample} must remain forbidden to the knowledge package`,
  );
}
assert.equal(knowledgeImportIsForbidden('node:path'), false);
assert.equal(
  knowledgeImportIsForbidden('@wild-force/contracts/knowledge'),
  false,
);

for (const sourcePath of knowledgeSourceFiles) {
  const source = await readFile(sourcePath, 'utf8');
  const relativePath = path.relative(repositoryRoot, sourcePath);
  for (const specifier of moduleSpecifiers(source)) {
    assert.equal(
      knowledgeImportIsForbidden(specifier),
      false,
      `${relativePath} must not depend on web, Next.js or database code`,
    );
  }
}

const contractSourceFiles = await collectSourceFiles(
  path.join(repositoryRoot, 'packages', 'contracts', 'src'),
);
for (const sourcePath of contractSourceFiles) {
  const source = await readFile(sourcePath, 'utf8');
  const relativePath = path.relative(repositoryRoot, sourcePath);
  for (const specifier of moduleSpecifiers(source)) {
    const normalized = specifier.replaceAll('\\', '/');
    const pathSegments = normalized
      .split('/')
      .filter((segment) => segment && segment !== '.' && segment !== '..');
    assert.equal(
      normalized === 'next' ||
        normalized.startsWith('next/') ||
        pathSegments.includes('apps') ||
        normalized === '@wild-force/web' ||
        normalized.startsWith('@wild-force/web/'),
      false,
      `${relativePath} must not depend on the web app or Next.js`,
    );
  }
}

console.log('✓ formal workspace structure is pinned');
