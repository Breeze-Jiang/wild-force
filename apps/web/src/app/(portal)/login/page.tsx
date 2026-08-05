import type { Metadata } from 'next';
import { LoginExperience } from '../../../features/formal-shell/login-experience';

export const metadata: Metadata = {
  title: '本地模拟登录',
};

export default function LoginPage() {
  return <LoginExperience />;
}
