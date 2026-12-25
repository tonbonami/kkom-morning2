// 우리 서버(/api)로 보내는 쓰기에 로그인 열쇠를 싣는다 — 서버가 「두 사람이 보낸 것」인지 알게(lib/apiGuard.server.ts).
//   열쇠가 아직 없거나 늦으면 그냥 보낸다(잠그기 전엔 그대로 되고, 잠근 뒤엔 서버가 401 → 열쇠를 새로 받아 한 번 더).
import { getClientAuth } from './auth';
import { isDemo } from './demo';
import { usingEmulator } from './emu';

const SKIP = new Set(['/api/auth/login', '/api/presence-leave']);   // 열쇠를 받는 곳 · 비콘(머리글을 못 싣는다)
const WAIT_MS = 2500;

async function keyNow(fresh = false): Promise<string | null> {
  try {
    const auth = getClientAuth();
    // 앱을 막 켠 참이면 로그인 확인이 아직 안 끝났을 수 있다(AuthGate 가 먼저 연다) → 끝나기를 잠깐 기다린다
    const key = auth.currentUser ? auth.currentUser.getIdToken(fresh) : auth.authStateReady().then(() => auth.currentUser?.getIdToken(fresh) ?? null);
    return await Promise.race([key, new Promise<null>((r) => setTimeout(() => r(null), WAIT_MS))]);
  } catch { return null; }
}

let installed = false;
export function installApiFetch(): void {
  if (installed || typeof window === 'undefined' || isDemo() || usingEmulator) return;
  installed = true;
  const send = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (input instanceof Request || String(init?.method ?? 'GET').toUpperCase() !== 'POST') return send(input, init);
    let url: URL;
    try { url = new URL(String(input), window.location.href); } catch { return send(input, init); }
    if (url.origin !== window.location.origin || !url.pathname.startsWith('/api/') || SKIP.has(url.pathname)) return send(input, init);
    const headers = new Headers(init?.headers);
    if (headers.has('authorization')) return send(input, init);
    const key = await keyNow();
    if (key) headers.set('authorization', `Bearer ${key}`);
    const res = await send(input, { ...init, headers });
    if (res.status !== 401 || res.headers.get('x-kk-auth') !== '1') return res;
    const again = await keyNow(true);
    if (!again) return res;
    headers.set('authorization', `Bearer ${again}`);
    return send(input, { ...init, headers });
  };
}
