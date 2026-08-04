import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@wild-force/contracts', '@wild-force/ui'],
};

export default nextConfig;
