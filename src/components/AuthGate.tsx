'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ensureClientAuth, observeNativeAuth, storedIdentity } from '@/lib/auth';
import { isDemo } from '@/lib/demo';

// 2단계(잠근 규칙 배포) 뒤에만 '1' — 그 전(1단계)엔 문이 열려 있으니 열쇠를 못 받아도 앱은 그냥 연다(Claude 2026-11-29).
//   1단계에 막아 두면 Auth 설정·네트워크 문제 하나로 두 사람이 앱에 못 들어간다.
const AUTH_REQUIRED = process.env.NEXT_PUBLIC_AUTH_REQUIRED === '1';
const AUTH_TIMEOUT_MS = 8000;   // WKWebView 에서 authStateReady 가 안 끝나는 경우 대비

export default function AuthGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  // 왜: 서버 렌더에는 URL query가 없어 시연 여부를 모른다. 첫 렌더는 항상 같게 두고 effect에서만 시연을 푼다.
  const bypass = pathname === '/login';
  const [ready, setReady] = useState(bypass);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (bypass || isDemo()) { setReady(true); return; }
    let live = true;
    const stop = observeNativeAuth();
    const timeout = new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error('auth_timeout')), AUTH_TIMEOUT_MS));
    Promise.race([ensureClientAuth(), timeout]).then((result) => {
      if (!live) return;
      if (result === 'ready' || result === 'demo') setReady(true);
      // 1단계: 저장된 로그인은 있는데 코드가 없는 옛 기기 — 그냥 연다. 코드가 거절됐으면(새 코드로 바뀜) 로그인으로.
      else if (result === 'missing' && !AUTH_REQUIRED && storedIdentity()) setReady(true);
      else router.replace('/login');
    }).catch(() => {
      if (!live) return;
      if (AUTH_REQUIRED) setFailed(true); else setReady(true);
    });
    return () => { live = false; stop(); };
  }, [bypass, router]);

  if (ready) return <>{children}</>;
  return (
    <div className="min-h-app flex items-center justify-center bg-[#fff8fa] px-6 text-center">
      <div role="status" className="text-sm font-semibold text-[#a45172]">
        {failed ? '연결을 확인한 뒤 다시 열어 주세요' : '우리 공간의 열쇠를 준비하고 있어요'}
      </div>
    </div>
  );
}
