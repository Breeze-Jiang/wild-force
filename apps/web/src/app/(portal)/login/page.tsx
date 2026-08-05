import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: '本地模拟登录',
};

export default function LoginPage() {
  return (
    <section aria-labelledby="auth-title" className="portal-placeholder">
      <p>LOCAL / SIMULATED ACCESS</p>
      <h1 id="auth-title">进入野性力量</h1>
      <p>内测交互演示，不会发送短信或邮件。</p>
    </section>
  );
}
