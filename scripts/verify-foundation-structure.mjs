import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const required = [
  '.node-version',
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'tsconfig.base.json',
  'apps/web/package.json',
  'packages/contracts/package.json',
  'packages/ui/package.json',
];

for (const filePath of required) {
  await assert.doesNotReject(
    () => readFile(filePath, 'utf8'),
    `Missing ${filePath}`,
  );
}

const rootPackage = JSON.parse(await readFile('package.json', 'utf8'));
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
assert.equal((await readFile('.node-version', 'utf8')).trim(), '24.15.0');

const workspaces = await readFile('pnpm-workspace.yaml', 'utf8');
assert.match(workspaces, /apps\/\*/);
assert.match(workspaces, /packages\/\*/);
assert.match(workspaces, /saveExact: true/);
assert.match(workspaces, /strictPeerDependencies: true/);
assert.match(workspaces, /autoInstallPeers: false/);
assert.match(workspaces, /allowBuilds:\r?\n\s+sharp: true/);

const webPackage = JSON.parse(
  await readFile('apps/web/package.json', 'utf8'),
);
const contractsPackage = JSON.parse(
  await readFile('packages/contracts/package.json', 'utf8'),
);
assert.equal(webPackage.devDependencies.typescript, '6.0.3');
assert.equal(webPackage.dependencies.next, '16.2.12');
assert.equal(webPackage.dependencies.react, '19.2.8');
assert.equal(webPackage.dependencies['react-dom'], '19.2.8');
assert.equal(contractsPackage.devDependencies.typescript, '6.0.3');

const lockfile = await readFile('pnpm-lock.yaml', 'utf8');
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

console.log('✓ formal workspace structure is pinned');
