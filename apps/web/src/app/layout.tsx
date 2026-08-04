import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { getRuntimeConfig } from '../lib/runtime-config';
import './globals.css';

export const metadata: Metadata = {
  title: 'Wild Force Engineering Foundation',
  description: '野性力量正式工程地基验证页',
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const config = getRuntimeConfig(process.env);

  return (
    <html lang="zh-CN" data-app-environment={config.APP_ENV}>
      <body>{children}</body>
    </html>
  );
}
