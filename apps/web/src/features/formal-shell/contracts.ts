export type IdentityMode = 'guest' | 'account';
export type AuthIntent = 'login' | 'register';
export type IdentityChannel = 'email' | 'phone';
export type AuthMethod = 'password' | 'code';

export type MockAuthInput = {
  intent: AuthIntent;
  channel: IdentityChannel;
  method: AuthMethod;
  identifier: string;
  secret: string;
};

export type MockAuthErrors = Partial<
  Record<'identifier' | 'secret', string>
>;

export type MockAuthResult =
  | { ok: true }
  | { ok: false; errors: MockAuthErrors };

const DEMO_CODE = '246810';
const WHITELIST = new Set(['demo@wildforce.local', '13800138000']);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^1\d{10}$/;

export function parseIdentityMode(
  value: string | string[] | undefined,
): IdentityMode {
  return value === 'account' ? 'account' : 'guest';
}

export function validateMockAuth(input: MockAuthInput): MockAuthResult {
  const identifier = input.identifier.trim();
  const secret = input.secret.trim();
  const errors: MockAuthErrors = {};

  if (
    (input.channel === 'email' && !EMAIL_PATTERN.test(identifier)) ||
    (input.channel === 'phone' && !PHONE_PATTERN.test(identifier))
  ) {
    errors.identifier =
      input.channel === 'email'
        ? '请输入有效的邮箱地址'
        : '请输入 11 位中国大陆手机号';
  }

  if (
    !errors.identifier &&
    input.intent === 'register' &&
    !WHITELIST.has(identifier)
  ) {
    errors.identifier = '该账号尚未获得内测资格，请联系管理员';
  }

  if (input.method === 'code' && secret !== DEMO_CODE) {
    errors.secret = '请输入演示验证码 246810';
  }

  if (input.method === 'password' && secret.length < 6) {
    errors.secret = '密码至少需要 6 个字符';
  }

  return Object.keys(errors).length === 0
    ? { ok: true }
    : { ok: false, errors };
}
