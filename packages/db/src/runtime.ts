const DATABASE_URL = 'DATABASE_URL';
const DATABASE_SSL_MODE = 'DATABASE_SSL_MODE';
const DATABASE_POOL_MAX = 'DATABASE_POOL_MAX';

export type DatabaseSslMode = 'require' | 'disable';

export type DatabaseRuntimeConfig =
  | {
      status: 'disabled';
      reason: 'missing-url' | 'placeholder-url';
    }
  | {
      status: 'ready';
      connectionString: string;
      sslMode: DatabaseSslMode;
      poolMax: number;
    };

export type DatabaseRuntimePreflight =
  | {
      status: 'disabled';
      reason: 'missing-url' | 'placeholder-url';
    }
  | {
      status: 'ready';
      sslMode: DatabaseSslMode;
      poolMax: number;
      host: string;
      database: string;
    };

const PLACEHOLDER_HOSTS = new Set([
  'localhost.example',
  'postgres.example',
  'your-host',
  'your-hostname',
]);

function parseSslMode(value: string | undefined): DatabaseSslMode {
  if (value === undefined || value === '') return 'require';
  if (value === 'require' || value === 'disable') return value;
  throw new Error('DATABASE_SSL_MODE must be require or disable');
}

function parsePoolMax(value: string | undefined): number {
  if (value === undefined || value === '') return 10;
  if (!/^\d+$/.test(value)) throw new Error('DATABASE_POOL_MAX must be an integer from 1 to 50');
  const poolMax = Number(value);
  if (!Number.isSafeInteger(poolMax) || poolMax < 1 || poolMax > 50) {
    throw new Error('DATABASE_POOL_MAX must be an integer from 1 to 50');
  }
  return poolMax;
}

function parseConnectionString(value: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('DATABASE_URL must be a valid postgresql:// URL');
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error('DATABASE_URL must use the postgresql:// protocol');
  }
  if (!parsed.hostname || PLACEHOLDER_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error('DATABASE_URL must point to a configured database host');
  }
  if (!parsed.pathname || parsed.pathname === '/') {
    throw new Error('DATABASE_URL must include a database name');
  }
  if (!parsed.username || !parsed.password) {
    throw new Error('DATABASE_URL must include database credentials');
  }
  return parsed;
}

export function parseDatabaseRuntimeConfig(
  env: Record<string, string | undefined>,
): DatabaseRuntimeConfig {
  const rawUrl = env[DATABASE_URL]?.trim();
  if (!rawUrl) return { status: 'disabled', reason: 'missing-url' };
  if (rawUrl.includes('<') || rawUrl.includes('>') || rawUrl.includes('CHANGE_ME')) {
    return { status: 'disabled', reason: 'placeholder-url' };
  }
  parseConnectionString(rawUrl);
  return {
    status: 'ready',
    connectionString: rawUrl,
    sslMode: parseSslMode(env[DATABASE_SSL_MODE]?.trim()),
    poolMax: parsePoolMax(env[DATABASE_POOL_MAX]?.trim()),
  };
}

export function buildDatabaseRuntimePreflight(
  env: Record<string, string | undefined>,
): DatabaseRuntimePreflight {
  const config = parseDatabaseRuntimeConfig(env);
  if (config.status === 'disabled') return config;
  const parsed = parseConnectionString(config.connectionString);
  return {
    status: 'ready',
    sslMode: config.sslMode,
    poolMax: config.poolMax,
    host: parsed.hostname,
    database: decodeURIComponent(parsed.pathname.slice(1)),
  };
}

export function redactDatabaseUrl(value: string): string {
  try {
    const parsed = parseConnectionString(value);
    parsed.username = parsed.username ? '<redacted>' : '';
    parsed.password = '<redacted>';
    return parsed.toString();
  } catch {
    return '<invalid-database-url>';
  }
}
