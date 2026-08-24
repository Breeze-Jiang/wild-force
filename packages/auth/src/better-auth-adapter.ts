import { betterAuth, type Auth, type BetterAuthOptions } from 'better-auth';
import { toNextJsHandler } from 'better-auth/next-js';
import { emailOTP } from 'better-auth/plugins';
import { evaluateAllowlist } from './policy';

type BetterAuthDatabase = NonNullable<BetterAuthOptions['database']>;
type EmailOtpSender = NonNullable<
  Parameters<typeof emailOTP>[0]['sendVerificationOTP']
>;

export type CreateWildForceBetterAuthInput = {
  database: BetterAuthDatabase;
  baseURL: string;
  secret: string;
  isAllowlisted: (normalizedIdentifier: string) => Promise<boolean>;
  sendVerificationOTP?: EmailOtpSender;
};

function assertConfig(input: CreateWildForceBetterAuthInput): void {
  if (!input || typeof input !== 'object') throw new TypeError('auth configuration is required');
  if (typeof input.database !== 'function' && (!input.database || typeof input.database !== 'object')) {
    throw new TypeError('auth database adapter is required');
  }
  if (typeof input.baseURL !== 'string' || !input.baseURL.trim()) {
    throw new TypeError('auth baseURL must not be empty');
  }
  if (typeof input.secret !== 'string' || input.secret.trim().length < 16) {
    throw new TypeError('auth secret must be at least 16 characters');
  }
  if (typeof input.isAllowlisted !== 'function') {
    throw new TypeError('auth allowlist resolver is required');
  }
}

/**
 * Project-owned Better Auth factory.
 *
 * The database adapter and allowlist resolver are injected so this module can
 * be exercised with Better Auth's memory adapter without coupling production
 * code to a database driver. The factory never sends email or SMS itself.
 */
export function createWildForceBetterAuth(
  input: CreateWildForceBetterAuthInput,
): Auth {
  assertConfig(input);

  const configured = betterAuth({
    database: input.database,
    baseURL: input.baseURL.trim().replace(/\/$/, ''),
    secret: input.secret,
    emailAndPassword: {
      enabled: true,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    plugins: input.sendVerificationOTP
      ? [
          emailOTP({
            sendVerificationOnSignUp: false,
            sendVerificationOTP: input.sendVerificationOTP,
          }),
        ]
      : [],
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const identifier = typeof user.email === 'string' ? user.email : '';
            const decision = evaluateAllowlist({
              identifier,
              allowlistedIdentifiers: [identifier],
            });

            if (decision.status === 'rejected' && decision.reason === 'malformed') {
              return false;
            }

            const allowed = await input.isAllowlisted(decision.normalizedIdentifier);
            if (!allowed) return false;
            return { data: { ...user, email: decision.normalizedIdentifier } };
          },
        },
      },
    },
  });

  // Better Auth's generic Auth type is invariant in its inferred options;
  // expose the stable project boundary while retaining the concrete instance
  // internally. The runtime object is the verified Better Auth instance above.
  return configured as unknown as Auth;
}

export type WildForceBetterAuthHandler = ReturnType<typeof toNextJsHandler>;

export function createWildForceBetterAuthHandler(auth: Auth): WildForceBetterAuthHandler {
  if (!auth || typeof auth.handler !== 'function') {
    throw new TypeError('Better Auth instance is required');
  }
  return toNextJsHandler(auth);
}
