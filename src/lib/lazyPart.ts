// 처음엔 안 보이는 큰 화면을 나중에 받는다 — 홈이 먼저 뜨게(12/25 속도).
//   받다가 끊기면 혼자 다시 받는다. 그냥 두면 받기 실패가 화면 전체를 멈추게 한다.
//   새로 배포해서 옛 파일이 없어진 경우엔 다시 받아도 안 되므로, 인터넷이 되는데 네 번 실패하면 한 번 새로 연다.
import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';

const RELOADED = 'kk-lazy-reload';

export async function keepTrying<T>(load: () => Promise<T>): Promise<T> {
  for (let n = 0; ; n++) {
    try { return await load(); } catch (e) {
      console.warn('화면 조각을 못 받음', n + 1, e);
      if (n >= 3 && navigator.onLine) {
        let last = 0;
        try { last = Number(sessionStorage.getItem(RELOADED)) || 0; } catch { /* 못 읽으면 처음으로 친다 */ }
        if (Date.now() - last > 5 * 60_000) {
          try { sessionStorage.setItem(RELOADED, String(Date.now())); window.location.reload(); } catch { /* 표시를 못 남기면 새로 열지 않는다(되풀이 막기) */ }
        }
      }
      await new Promise((r) => setTimeout(r, Math.min(800 * 2 ** n, 15_000)));
    }
  }
}

export function lazyPart<P extends object>(load: () => Promise<{ default: ComponentType<P> }>): ComponentType<P> {
  return dynamic<P>(() => keepTrying(load), { ssr: false });
}

/** 화면이 한 번 그려지고 한가해지면 */
export function whenIdle(run: () => void, atMost = 1200): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(run, { timeout: atMost });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(run, Math.min(atMost, 400));   // 아이폰 사파리엔 아직 없다
  return () => window.clearTimeout(id);
}
