# Wild Force Cloud Migration Connection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Provide a credential-safe, explicitly confirmed command to migrate the approved Alibaba Cloud `wild_force` database, verify it, and grant `wf_app` only the application runtime permissions it needs.

**Architecture:** Keep cloud-target parsing, migration loading, SQL verification, and output shaping in an injectable Node library. A thin CLI consumes `DATABASE_MIGRATION_URL` only, has a non-connecting preflight mode by default, and invokes the existing project-owned PostgreSQL migration driver only after an explicit confirmation. The runtime `DATABASE_URL` remains separate and is never read by this command.

**Tech Stack:** Node.js 24.15.0, TypeScript 6.0.3, PostgreSQL 17 with pgvector 0.8.0.2, project-owned `pg` 8.22.0 driver, Vitest 4.1.10.

## Global Constraints

- `DATABASE_MIGRATION_URL` is for `wf_owner` maintenance only; `DATABASE_URL` is for `wf_app` runtime only.
- Require TLS (`DATABASE_SSL_MODE=require`) and database name `wild_force`; never permit a cloud migration against another database.
- Preflight must not connect, mutate, or emit credentials. Apply must require `WILD_FORCE_CLOUD_MIGRATION_CONFIRM=apply`.
- Never print connection strings, passwords, SQL text, query text, raw database errors, user data, cookies, or model credentials.
- Load exactly `0000_last_sumo.sql` through `0008_history_answer_versions.sql` in filename order and apply them through `applyMigrations` with `wild_force_migration_journal`.
- Grant `wf_app` explicit current-table and current-sequence privileges only. Do not grant schema creation, database/role administration, extension management, journal access, or default privileges for future tables.
- The command may use the temporary public `/32` only during the approved local verification window. Removing the whitelist remains a manual cloud-console step after successful evidence collection.
- Do not deploy Next.js, enable production Cookies, register real users, project content, or write real chat history in this slice.

---

## File Structure

- Create `scripts/cloud-migration-lib.mjs`: pure parsing, fixed migration loader, verification queries, explicit permission statements, redacted result formatting, and dependency-injected orchestration.
- Create `scripts/cloud-migrate.mjs`: process entry point, JSON-only safe output, exit code mapping, and pool lifecycle.
- Create `tests/integration/cloud-migration-cli.test.ts`: isolated contract tests with injected fake pools/drivers and spawned CLI tests that never contain real secrets.
- Modify `package.json`: register `db:migrate:cloud:preflight` and `db:migrate:cloud` using `apps/web/.env.local`.
- Modify `scripts/verify-project-contracts.mjs`: assert the two commands, exact confirmation string, expected migration IDs, secret-redaction rule, and absence of `DATABASE_URL` runtime use in the cloud migration library.
- Modify `ARCHITECTURE.md` and `PROJECT_STATUS.md`: record only observed migration evidence after the real command has completed; until then state that cloud runtime remains No-Go.

### Task 1: Build the pure cloud migration contract

**Files:**
- Create: `scripts/cloud-migration-lib.mjs`
- Test: `tests/integration/cloud-migration-cli.test.ts`

**Interfaces:**
- Consumes: `parseDatabaseRuntimeConfig`, `buildDatabaseRuntimePreflight`, `redactDatabaseUrl` from `@wild-force/db/runtime`; `applyMigrations` and `MigrationDefinition` from `@wild-force/db/migrator`; `MIGRATION_JOURNAL_TABLE` from `@wild-force/db/pg-driver`.
- Produces: `parseCloudMigrationConfig(env)`, `loadCloudMigrations(repositoryRoot)`, `runCloudMigration(input)`, and `toSafeCloudMigrationResult(result)`.

- [ ] **Step 1: Write failing contract tests for configuration and migration loading.**

```ts
it('accepts only an explicit owner URL for wild_force with required TLS', () => {
  expect(() => parseCloudMigrationConfig({
    DATABASE_MIGRATION_URL: 'postgresql://wf_owner:secret@pg.example.com/not_wild_force',
    DATABASE_SSL_MODE: 'require',
  })).toThrow('Cloud migration requires database wild_force');
  expect(() => parseCloudMigrationConfig({
    DATABASE_MIGRATION_URL: 'postgresql://wf_owner:secret@pg.example.com/wild_force',
    DATABASE_SSL_MODE: 'disable',
  })).toThrow('Cloud migration requires DATABASE_SSL_MODE=require');
});

it('loads exactly the approved ordered migration files', async () => {
  await expect(loadCloudMigrations(repositoryRoot)).resolves.toMatchObject([
    { id: '0000_last_sumo' },
    { id: '0008_history_answer_versions' },
  ]);
});
```

- [ ] **Step 2: Run the focused test and observe its expected failure.**

Run: `corepack pnpm vitest run --config vitest.integration.config.ts tests/integration/cloud-migration-cli.test.ts`

Expected: FAIL because `cloud-migration-lib.mjs` has not been created.

- [ ] **Step 3: Implement pure configuration and fixed migration loading.**

```js
const migrationFiles = [
  '0000_last_sumo.sql', '0001_salty_queen_noir.sql', '0002_misty_iceman.sql',
  '0003_expand_knowledge_record_ids.sql', '0004_auth_tables.sql', '0005_auth_quota.sql',
  '0006_history.sql', '0007_feedback.sql', '0008_history_answer_versions.sql',
];

export function parseCloudMigrationConfig(env) {
  const config = parseDatabaseRuntimeConfig({
    DATABASE_URL: env.DATABASE_MIGRATION_URL,
    DATABASE_SSL_MODE: env.DATABASE_SSL_MODE,
    DATABASE_POOL_MAX: env.DATABASE_POOL_MAX ?? '2',
  });
  if (config.status !== 'ready') throw new CloudMigrationUsageError('DATABASE_MIGRATION_URL is required.');
  const preflight = buildDatabaseRuntimePreflight({ DATABASE_URL: config.connectionString, DATABASE_SSL_MODE: config.sslMode, DATABASE_POOL_MAX: String(config.poolMax) });
  if (preflight.status !== 'ready' || preflight.database !== 'wild_force') throw new CloudMigrationUsageError('Cloud migration requires database wild_force.');
  if (preflight.sslMode !== 'require') throw new CloudMigrationUsageError('Cloud migration requires DATABASE_SSL_MODE=require.');
  return { config, preflight };
}
```

- [ ] **Step 4: Add redaction and confirmation tests before orchestration.**

```ts
it('does not apply or construct a pool without the literal apply confirmation', async () => {
  const createPool = vi.fn();
  await expect(runCloudMigration({ env: validEnv, mode: 'apply', createPool })).rejects.toThrow(
    'Set WILD_FORCE_CLOUD_MIGRATION_CONFIRM=apply',
  );
  expect(createPool).not.toHaveBeenCalled();
});

it('returns only safe fields when a migration query fails', async () => {
  await expect(runCloudMigration(failingInput)).rejects.toMatchObject({ code: 'CLOUD_MIGRATION_FAILED' });
  expect(JSON.stringify(await captureSafeFailure(failingInput))).not.toContain('secret');
});
```

- [ ] **Step 5: Implement the injected apply and verification flow.**

```js
export async function runCloudMigration({ env, mode, repositoryRoot, createPool, applyMigrations }) {
  const { config, preflight } = parseCloudMigrationConfig(env);
  const migrations = await loadCloudMigrations(repositoryRoot);
  if (mode === 'preflight') return { status: 'ready', mode, preflight, migrationCount: migrations.length };
  if (env.WILD_FORCE_CLOUD_MIGRATION_CONFIRM !== 'apply') {
    throw new CloudMigrationUsageError('Set WILD_FORCE_CLOUD_MIGRATION_CONFIRM=apply to run cloud migrations.');
  }
  const pool = createPool(config);
  try {
    const migration = await applyMigrations(createPostgresMigrationDriver(pool), migrations);
    await grantRuntimePrivileges(pool, 'wf_app');
    const verification = await verifyCloudDatabase(pool);
    return { status: 'migrated', mode, preflight, migration, verification };
  } finally {
    await pool.end();
  }
}
```

- [ ] **Step 6: Run the focused contract test and type check.**

Run: `corepack pnpm vitest run --config vitest.integration.config.ts tests/integration/cloud-migration-cli.test.ts && corepack pnpm typecheck`

Expected: PASS; no output contains the test URL password `secret`.

### Task 2: Apply explicit app permissions and verify the negative boundary

**Files:**
- Modify: `scripts/cloud-migration-lib.mjs`
- Modify: `tests/integration/cloud-migration-cli.test.ts`

**Interfaces:**
- Consumes: connected `ManagedPostgresPool` using `wf_owner`.
- Produces: `grantRuntimePrivileges(pool, role)` and `verifyCloudDatabase(pool)` returning booleans/counts only.

- [ ] **Step 1: Write failing tests for exact permission SQL and safe verification fields.**

```ts
it('grants wf_app explicit application tables but never the migration journal', async () => {
  await grantRuntimePrivileges(pool, 'wf_app');
  expect(executedSql.join('\n')).toContain('GRANT CONNECT ON DATABASE "wild_force" TO "wf_app"');
  expect(executedSql.join('\n')).toContain('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE');
  expect(executedSql.join('\n')).not.toContain('wild_force_migration_journal');
  expect(executedSql.join('\n')).not.toContain('ALTER DEFAULT PRIVILEGES');
});

it('reports journal, vector, core table and role-boundary facts without rows', async () => {
  await expect(verifyCloudDatabase(pool)).resolves.toEqual(expect.objectContaining({
    journalCount: 9,
    vector: { installed: true, version: '0.8.0.2', schema: 'public' },
    coreTablesPresent: true,
  }));
});
```

- [ ] **Step 2: Run the focused test and observe its expected failure.**

Run: `corepack pnpm vitest run --config vitest.integration.config.ts tests/integration/cloud-migration-cli.test.ts`

Expected: FAIL because grant and verification functions do not exist.

- [ ] **Step 3: Implement a fixed, quoted table/sequence permission allowlist.**

```js
const applicationTables = [
  'knowledge_active_pointer', 'knowledge_claims', 'knowledge_content_items', 'knowledge_creators',
  'knowledge_evidence_relations', 'knowledge_review_targets', 'knowledge_reviews', 'knowledge_segments',
  'knowledge_snapshot_fingerprints', 'knowledge_snapshot_records', 'knowledge_snapshots', 'knowledge_sources',
  'knowledge_embeddings', 'account', 'auth_allowlist', 'session', 'user', 'verification',
  'auth_quota_buckets', 'auth_quota_idempotency_keys', 'history_conversations', 'history_turns',
  'history_answer_versions', 'history_answer_version_reservations', 'feedback_submissions', 'feedback_audits',
];

export async function grantRuntimePrivileges(pool, role) {
  if (role !== 'wf_app') throw new CloudMigrationUsageError('Cloud migration only grants the approved wf_app role.');
  const names = applicationTables.map((name) => `"${name}"`).join(', ');
  await pool.query('GRANT CONNECT ON DATABASE "wild_force" TO "wf_app";');
  await pool.query('GRANT USAGE ON SCHEMA public TO "wf_app";');
  await pool.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE ${names} TO "wf_app";`);
  await pool.query('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO "wf_app";');
}
```

- [ ] **Step 4: Implement metadata-only verification and a database-side negative privilege probe.**

Use `pg_extension` to query only `extname`, `extversion`, and schema; use `to_regclass` for `wild_force_migration_journal` plus the required Better Auth, allowlist, quota, history and feedback tables; query `has_table_privilege('wf_app', 'public.wild_force_migration_journal', 'SELECT')` and require `false`; query `has_database_privilege('wf_app', current_database(), 'CREATE')` and require `false`. Do not `SET ROLE`, inspect rows, or use `wf_app` credentials in this command.

- [ ] **Step 5: Run focused tests and static guards.**

Run: `corepack pnpm vitest run --config vitest.integration.config.ts tests/integration/cloud-migration-cli.test.ts && corepack pnpm lint && corepack pnpm typecheck`

Expected: PASS; grant list contains every current application table, excludes the journal, and returns no database contents.

### Task 3: Add the executable CLI and repository guard

**Files:**
- Create: `scripts/cloud-migrate.mjs`
- Modify: `package.json`
- Modify: `scripts/verify-project-contracts.mjs`
- Modify: `tests/integration/cloud-migration-cli.test.ts`

**Interfaces:**
- Consumes: `runCloudMigration` and `toSafeCloudMigrationResult` from `scripts/cloud-migration-lib.mjs`.
- Produces: `db:migrate:cloud:preflight` and `db:migrate:cloud`, each printing one JSON object and returning a non-zero exit on failure.

- [ ] **Step 1: Write failing spawned-CLI tests.**

```ts
it('preflights without opening a connection and prints a credential-free JSON result', async () => {
  const result = await runCli(['--preflight'], { DATABASE_MIGRATION_URL: validTestUrl });
  expect(result.code).toBe(0);
  expect(result.stdout).toContain('"migrationCount":9');
  expect(result.stdout).not.toContain('secret');
});

it('refuses apply without an explicit confirmation', async () => {
  const result = await runCli(['--apply'], { DATABASE_MIGRATION_URL: validTestUrl });
  expect(result.code).toBe(2);
  expect(result.stdout).toContain('CLOUD_MIGRATION_CONFIRMATION_REQUIRED');
});
```

- [ ] **Step 2: Implement CLI mode parsing and safe error normalization.**

```js
const mode = process.argv.slice(2).join(' ') === '--preflight' ? 'preflight'
  : process.argv.slice(2).join(' ') === '--apply' ? 'apply' : undefined;
if (!mode) {
  process.stdout.write('{"status":"failed","code":"CLOUD_MIGRATION_USAGE"}\n');
  process.exitCode = 2;
} else {
  try {
    const result = await runCloudMigration({ env: process.env, mode, repositoryRoot, createPool: createPostgresPool, applyMigrations });
    process.stdout.write(`${JSON.stringify(toSafeCloudMigrationResult(result))}\n`);
  } catch (error) {
    process.stdout.write(`${JSON.stringify(toSafeCloudMigrationFailure(error))}\n`);
    process.exitCode = error instanceof CloudMigrationUsageError ? 2 : 1;
  }
}
```

- [ ] **Step 3: Register exact root scripts.**

```json
"db:migrate:cloud:preflight": "node --env-file=apps/web/.env.local scripts/cloud-migrate.mjs --preflight",
"db:migrate:cloud": "node --env-file=apps/web/.env.local scripts/cloud-migrate.mjs --apply"
```

- [ ] **Step 4: Extend project-contract guards.**

Add checks that the implementation contains the exact nine migration filenames; never references `process.env.DATABASE_URL`; rejects non-`wild_force` targets and `DATABASE_SSL_MODE=disable`; requires the literal confirmation `apply`; and includes a journal privilege negative check for `wf_app`.

- [ ] **Step 5: Run focused verification.**

Run: `corepack pnpm vitest run --config vitest.integration.config.ts tests/integration/cloud-migration-cli.test.ts && node scripts/verify-project-contracts.mjs && git diff --check`

Expected: PASS. The CLI unit process never opens a real database connection and its complete captured output contains no credentials.

### Task 4: Perform the authorized cloud evidence loop and update durable state

**Files:**
- Modify: `ARCHITECTURE.md`
- Modify: `PROJECT_STATUS.md`

**Interfaces:**
- Consumes: a locally configured `DATABASE_MIGRATION_URL` for `wf_owner` and `DATABASE_URL` for `wf_app`, neither supplied in chat.
- Produces: observed-only migration evidence and an explicit residual No-Go list.

- [ ] **Step 1: Confirm temporary network scope in Alibaba Cloud.**

In RDS, enable the public endpoint only for this verification window and add exactly the current computer's public IPv4 as a single `/32` whitelist entry. Do not add `0.0.0.0/0`, do not disclose the endpoint or credentials in project files, and do not enable unrelated DMS or audit services.

- [ ] **Step 2: Configure secrets locally without committing them.**

In `apps/web/.env.local`, set `DATABASE_MIGRATION_URL` to the `wf_owner` URL, `DATABASE_URL` to the `wf_app` URL, and `DATABASE_SSL_MODE=require`. Confirm `apps/web/.env.local` is ignored before executing. Do not place either value in a test, shell history excerpt, status document, or chat.

- [ ] **Step 3: Run non-connecting configuration preflight.**

Run: `corepack pnpm db:migrate:cloud:preflight`

Expected: one safe JSON result with `status:"ready"`, `database:"wild_force"`, `sslMode:"require"`, and `migrationCount:9`; no connection attempt, host credentials, or password output.

- [ ] **Step 4: Execute one confirmed migration run.**

Run: `WILD_FORCE_CLOUD_MIGRATION_CONFIRM=apply corepack pnpm db:migrate:cloud`

Expected: `status:"migrated"`; `applied` contains the nine approved IDs (or `skipped` contains an already-valid prefix); journal count reaches 9; vector reports `0.8.0.2` in `public`; all required core tables are present; `wf_app` journal select and database create checks are both `false`.

- [ ] **Step 5: Execute the same confirmed command again for idempotency evidence.**

Run: `WILD_FORCE_CLOUD_MIGRATION_CONFIRM=apply corepack pnpm db:migrate:cloud`

Expected: `applied:[]`, all nine IDs in `skipped`, and journal count still 9.

- [ ] **Step 6: Remove the temporary public route.**

After the two safe command results, delete the exact temporary `/32` whitelist entry and disable the public endpoint if the console allows it. Preserve only the command result metadata, not endpoint, credential, or IP data.

- [ ] **Step 7: Update durable project facts and run proportionate regression.**

Record the observed migration IDs/count, vector version/schema, core-table presence, app-role negative privileges, temporary whitelist removal, and residual No-Go items in `PROJECT_STATUS.md` and `ARCHITECTURE.md`. Run:

```bash
corepack pnpm vitest run --config vitest.integration.config.ts tests/integration/cloud-migration-cli.test.ts
corepack pnpm lint
corepack pnpm typecheck
node scripts/verify-project-contracts.mjs
git diff --check
```

Expected: all pass. Do not claim production deployment readiness; VPC deployment, HTTPS/domain, production Cookie verification, real registration, backup recovery drill, cost alerts, and long-term governance remain No-Go.

## Plan Self-Review

- Spec coverage: Tasks 1–3 implement config separation, explicit confirmation, nine-file migration loading, idempotent journal execution, redacted output, `vector`/table verification, and `wf_app` isolation. Task 4 covers the approved temporary public `/32` workflow, repeated-run evidence, revocation, and state updates.
- Placeholder scan: no unassigned implementation steps or open design decisions remain. The only manual actions are Alibaba Cloud console changes and local secret configuration, both intentionally outside source control.
- Type/interface consistency: `runCloudMigration` is the only orchestration entry used by the CLI; `parseCloudMigrationConfig`, `loadCloudMigrations`, `grantRuntimePrivileges`, and `verifyCloudDatabase` are defined before their use in later tasks.
