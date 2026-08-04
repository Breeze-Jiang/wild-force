import assert from 'node:assert/strict';
import { access, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
const forbiddenPackages = new Set([
  '@types/pg',
  'drizzle-kit',
  'drizzle-orm',
  'pg',
  'pg-boss',
  'pgvector',
]);

let databasePackageExists = true;
try {
  await access(path.join(repositoryRoot, 'packages', 'db'));
} catch {
  databasePackageExists = false;
}
assert.equal(
  databasePackageExists,
  false,
  'packages/db must not exist in the foundation slice',
);

const manifestPaths = ['package.json'];
for (const workspaceRoot of ['apps', 'packages']) {
  const entries = await readdir(path.join(repositoryRoot, workspaceRoot), {
    withFileTypes: true,
  });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      manifestPaths.push(path.join(workspaceRoot, entry.name, 'package.json'));
    }
  }
}

for (const manifestPath of manifestPaths) {
  const manifest = JSON.parse(
    await readFile(path.join(repositoryRoot, manifestPath), 'utf8'),
  );
  for (const section of [
    'dependencies',
    'devDependencies',
    'optionalDependencies',
    'peerDependencies',
  ]) {
    for (const packageName of Object.keys(manifest[section] ?? {})) {
      assert.equal(
        forbiddenPackages.has(packageName),
        false,
        `${manifestPath} declares ${packageName}, which is outside the foundation slice`,
      );
    }
  }
}

const lockfile = await readFile(
  path.join(repositoryRoot, 'pnpm-lock.yaml'),
  'utf8',
);
for (const packageName of forbiddenPackages) {
  const escapedName = packageName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  assert.doesNotMatch(
    lockfile,
    new RegExp(`(?:^|\\n)  ['\"]?${escapedName}@`, 'm'),
    `${packageName} is outside the foundation slice`,
  );
}

console.log('✓ database and queue dependencies are absent from the foundation slice');
