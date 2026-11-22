import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // As rotas do servidor leem o texto da Bíblia deste arquivo.
  outputFileTracingIncludes: { '/api/**': ['./public/biblia.json'] },
  async headers() {
    return [{ source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }] }];
  },
  turbopack: {
    rules: { '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' } },
  },
};

export default nextConfig;
