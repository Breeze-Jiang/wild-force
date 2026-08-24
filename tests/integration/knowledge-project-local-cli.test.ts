import { spawn } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const repositoryRoot = process.cwd();

function runProjectCommand(
  args: string[],
  envOverrides: Record<string, string | undefined> = {},
): Promise<{ code: number; stdout: string; stderr: string }> {
  const environment = { ...process.env } as Record<string, string | undefined>;
  for (const [key, value] of Object.entries(envOverrides)) {
    if (value === undefined) delete environment[key];
    else environment[key] = value;
  }
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [path.join(repositoryRoot, 'scripts', 'knowledge-project-local.mjs'), ...args],
      { cwd: repositoryRoot, env: environment, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => { stdout += chunk; });
    child.stderr.on('data', (chunk: string) => { stderr += chunk; });
    child.once('error', reject);
    child.once('close', (code) => resolve({ code: code ?? -1, stdout: stdout.trim(), stderr: stderr.trim() }));
  });
}

describe('knowledge:project-local command boundary', () => {
  it('rejects non-local database URLs before opening a connection', async () => {
    const result = await runProjectCommand(
      ['--version', '2026-08-07.1'],
      {
        WILD_FORCE_DATABASE_INTEGRATION_URL: 'postgres://user:secret@example.com/wild_force_adapter_test',
        DATABASE_URL: undefined,
      },
    );
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('localhost/127.0.0.1');
    expect(result.stdout).toBe('');
    expect(result.stderr).not.toContain('secret');
  });

  it('rejects unknown flags and malformed snapshot versions', async () => {
    await expect(
      runProjectCommand(['--unknown'], {
        WILD_FORCE_DATABASE_INTEGRATION_URL: undefined,
        DATABASE_URL: undefined,
      }),
    ).resolves.toMatchObject({ code: 2 });
    await expect(
      runProjectCommand(['--version', '../outside'], {
        WILD_FORCE_DATABASE_INTEGRATION_URL: undefined,
        DATABASE_URL: undefined,
      }),
    ).resolves.toMatchObject({ code: 2 });
  });
});
