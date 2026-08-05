import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { getRuntimeConfig } from '../lib/runtime-config';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: '野性力量 · 阿野',
    template: '%s · 野性力量',
  },
  description: '野性力量健身知识 Agent 本地演示',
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
