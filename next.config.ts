import type {NextConfig} from 'next';

const nextConfig: NextConfig = {
  // 화면(HTML)은 폰이 저장하지 않게 — 저장하면 새로 배포해도 옛 화면이 뜬다(8/26 사고, app/layout.tsx 설명). 이름에 점이 든 파일과 /api, /_next 는 뺀다.
  async headers() {
    return [{ source: '/((?!api/|_next/|.*\\..*).*)', headers: [{ key: 'Cache-Control', value: 'no-store, must-revalidate' }] }];
  },
  // 설정 › 버전 줄(11/29) — 지금 폰이 언제 올린 웹을 보고 있나(옛 화면을 붙들고 있으면 여기 시각이 오래됐다).
  env: {
    NEXT_PUBLIC_WEB_SHA: (process.env.VERCEL_GIT_COMMIT_SHA || 'local').slice(0, 7),
    NEXT_PUBLIC_WEB_BUILT: new Date().toISOString(),
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'placehold.co',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'drive.google.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        port: '',
        pathname: '/**',
      },
    ],
  },
};

export default nextConfig;