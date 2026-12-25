'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ensureClientAuth, getClientAuth, markAuthed, observeNativeAuth, storedIdentity, wasAuthed } from '@/lib/auth';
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
    let opened = false, settled = false, running = false;
    getClientAuth();   // 저장소가 읽기 전에 로그인 확인을 기다리려면 먼저 만들어져 있어야 한다
    const stop = observeNativeAuth();
    const open = () => { opened = true; setFailed(false); setReady(true); };
    // 지난번에 로그인된 폰이면 홈부터 연다 — 확인은 아래 run 이 뒤에서 끝낸다.
    const early = wasAuthed();
    if (early) open();
    // 열쇠를 못 받았다 — 1단계는 그냥 열고, 잠근 뒤엔 안내를 띄운 채 계속 다시 해 본다.
    const stuck = () => { if (!live || opened) return; if (AUTH_REQUIRED) setFailed(true); else open(); };
    const run = () => {
      if (!live || settled || running) return;
      running = true;
      ensureClientAuth().then((result) => {
        if (!live) return;
        settled = true;
        // 먼저 열었는데 저장된 열쇠가 사라져 있었다(새로 받음) — 열쇠 없이 시작한 구독은 이미 끊겼으니 한 번 새로 연다.
        //   표시를 지우고 열어서 다음엔 기다렸다 연다: 열쇠가 저장되지 않는 폰에서도 되풀이해 새로 열리지 않는다.
        if (result === 'fresh' && early) { markAuthed(null); window.location.reload(); return; }
        if (result === 'ready' || result === 'fresh' || result === 'demo') open();
        // 1단계: 저장된 로그인은 있는데 코드가 없는 옛 기기 — 그냥 연다. 코드가 거절됐으면(새 코드로 바뀜) 로그인으로.
        else if (result === 'missing' && !AUTH_REQUIRED && storedIdentity()) open();
        else router.replace('/login');
      }).catch(stuck).finally(() => { running = false; });
    };
    run();
    // 8초를 넘겨도 위 답은 계속 기다린다 — 예전엔 늦게라도 열쇠가 오면 풀려야 할 화면이 안내에 멈춰 있었다(12/25).
    const timer = window.setTimeout(stuck, AUTH_TIMEOUT_MS);
    const again = () => { if (document.visibilityState === 'visible') run(); };
    window.addEventListener('online', again);
    document.addEventListener('visibilitychange', again);
    return () => { live = false; stop(); clearTimeout(timer); window.removeEventListener('online', again); document.removeEventListener('visibilitychange', again); };
  }, [bypass, router]);

  if (ready) return <>{children}</>;
  return (
    <div className="min-h-app flex items-center justify-center bg-[#fff8fa] px-6 text-center">
      <div role="status" className="text-sm font-semibold text-[#a45172]">
        {failed ? '연결이 늦어지고 있어요. 이어지면 저절로 열려요' : '우리 공간의 열쇠를 준비하고 있어요'}
        {failed && <button onClick={() => window.location.reload()} className="mx-auto mt-4 block min-h-11 rounded-full bg-[#FB7BA8] px-6 text-white">다시 해 보기</button>}
      </div>
    </div>
  );
}
