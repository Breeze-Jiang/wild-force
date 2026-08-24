import { createAuthRuntime, type AuthRuntime } from './auth-runtime';

let serverAuthRuntime: AuthRuntime | undefined;

/** One server-process runtime shared by authentication, history and chat routes. */
export function getServerAuthRuntime(): AuthRuntime {
  if (serverAuthRuntime) return serverAuthRuntime;
  try {
    serverAuthRuntime = createAuthRuntime(process.env);
  } catch {
    serverAuthRuntime = {
      status: 'disabled',
      reason: 'invalid-database-config',
      close: async () => undefined,
    };
  }
  return serverAuthRuntime;
}

export function getAccountHistoryRouteRuntime(): AuthRuntime {
  return getServerAuthRuntime();
}

export function getAccountFeedbackRouteRuntime(): AuthRuntime {
  return getServerAuthRuntime();
}
