import type { Metadata, Viewport } from 'next';
import { Toaster } from '@/components/ui/toaster';
import { PwaRegister } from '@/components/pwa-register';
import PresenceHeartbeat from '@/components/PresenceHeartbeat';
import SnowEverywhere from '@/components/SnowEverywhere';
import AppViewportHeight from '@/components/AppViewportHeight';
import './globals.css';
import { cn } from '@/lib/utils';
import DemoProvider from '@/components/DemoProvider';
import AuthGate from '@/components/AuthGate';
import ErrorReporter from '@/components/ErrorReporter';

export const metadata: Metadata = {
  title: 'Kkom-Morning Companion',
  description: '꼬미의 아침을 여는 따뜻한 보살핌',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Kkom-Morning' },
};

// maximumScale 1 — 글씨 16px 보다 작은 입력칸을 누르면 아이폰이 화면을 확대·옆으로 옮겼다 되돌리며
// 입력칸이 좌우로 흔들리던 것(12/22 우댕 「입력하는 란이 좌우로 움직이고 흔들리는 오류」). 앱은 원래 확대가 꺼져 있다.
export const viewport: Viewport = {
  themeColor: '#10b981',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

// ⚠️ 배포가 폰에 바로 반영되게 — 화면은 배포할 때 미리 그려 두고(서버가 잠들어 있어도 바로 온다), 폰에는 「저장하지 마」(no-store)로 준다.
//   8/26엔 폰이 옛 HTML 을 붙들어 매번 새로 그리게(force-dynamic) 했는데, 두 사람만 쓰니 켤 때마다 잠든 서버를 깨우느라 0.3~0.8초를 기다렸다(12/25).
//   no-store 는 next.config.ts headers() 에 있다. 거기를 지우면 옛 화면 문제가 되살아난다.

const FONTS = 'https://fonts.googleapis.com/css2?family=PT+Sans:wght@400;700&family=Dongle:wght@400;700&family=IBM+Plex+Sans+KR:wght@400;500;600;700&family=Alex+Brush&family=Do+Hyeon&family=Gaegu:wght@400;700&display=swap';

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* 글꼴 목록(900줄 넘음)이 첫 그림을 막지 않게 — 인쇄용으로 받아 두었다가 다 오면 켠다(12/25 속도). 홈이 뜰 즈음엔 이미 와 있다. */}
        <link id="kk-fonts" rel="stylesheet" media="print" href={FONTS} suppressHydrationWarning />
        <script dangerouslySetInnerHTML={{ __html: "(function(l){if(!l)return;var on=function(){l.media='all'};l.addEventListener('load',on);if(l.sheet)on()})(document.getElementById('kk-fonts'))" }} />
        <noscript><link rel="stylesheet" href={FONTS} /></noscript>
      </head>
      <body className={cn("font-body antialiased")}>
        <ErrorReporter />
        <DemoProvider>
          <AuthGate>
            {children}
            <AppViewportHeight />
            <Toaster />
            <PwaRegister />
            <PresenceHeartbeat />
            <SnowEverywhere />
          </AuthGate>
        </DemoProvider>
      </body>
    </html>
  );
}
