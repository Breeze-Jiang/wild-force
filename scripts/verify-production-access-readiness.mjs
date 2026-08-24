import { buildDatabaseRuntimePreflight } from '@wild-force/db/runtime';

const environment = process.env.APP_ENV?.trim() || 'development';
const approval = process.env.WILD_FORCE_PRODUCTION_ACCESS_APPROVED?.trim();

function fail(message) {
  console.error(`✗ ${message}`);
  process.exitCode = 1;
}

function isPlaceholder(value) {
  const normalized = value.trim().toLowerCase();
  return (
    normalized === '' ||
    normalized.includes('change_me') ||
    normalized.includes('<') ||
    normalized.includes('>') ||
    normalized.startsWith('your-')
  );
}

if (environment !== 'production') {
  console.log('✓ production access remains No-Go outside APP_ENV=production; no external checks were performed');
} else if (approval !== 'true') {
  fail('No-Go: production access requires explicit WILD_FORCE_PRODUCTION_ACCESS_APPROVED=true; no credentials were used');
} else {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    fail('No-Go: DATABASE_URL is required for an approved production preflight');
  } else {
    try {
      const database = buildDatabaseRuntimePreflight({
        DATABASE_URL: databaseUrl,
        DATABASE_SSL_MODE: process.env.DATABASE_SSL_MODE,
        DATABASE_POOL_MAX: process.env.DATABASE_POOL_MAX,
      });
      if (database.status !== 'ready') {
        fail('No-Go: DATABASE_URL is missing or a placeholder');
      } else if (
        ['localhost', '127.0.0.1', '::1'].includes(database.host) ||
        /(?:^|[_-])(?:test|testing|adapter_test)(?:$|[_-])/i.test(database.database)
      ) {
        fail('No-Go: production preflight rejects localhost and test databases');
      } else {
        const apiKey = process.env.BAILIAN_API_KEY?.trim() ?? '';
        if (isPlaceholder(apiKey)) {
          fail('No-Go: BAILIAN_API_KEY is missing or a placeholder');
        } else {
          const baseUrl = process.env.BAILIAN_BASE_URL?.trim();
          if (baseUrl) {
            let parsedBaseUrl;
            try {
              parsedBaseUrl = new URL(baseUrl);
            } catch {
              fail('No-Go: BAILIAN_BASE_URL must be a valid HTTPS URL');
            }
            if (
              parsedBaseUrl &&
              (parsedBaseUrl.protocol !== 'https:' ||
                ['localhost', '127.0.0.1', '::1'].includes(parsedBaseUrl.hostname))
            ) {
              fail('No-Go: BAILIAN_BASE_URL must use a non-local HTTPS endpoint');
            }
          }
          if (process.exitCode !== 1) {
            console.log('✓ production access preflight passed without network calls; release gate remains No-Go until readiness evidence is approved');
          }
        }
      }
    } catch {
      fail('No-Go: DATABASE_URL failed the production runtime contract');
    }
  }
}

