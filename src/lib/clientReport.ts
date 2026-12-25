// 폰에서 난 오류를 서버로 — 화면이 죽거나, 저장이 규칙에 막히거나, 아무도 안 받은 오류가 났을 때.
//   글 내용은 안 싣는다(오류 문장·화면 이름·코드 자리만). 시연·연습·시험에선 안 보낸다.
import { isDemo } from './demo';
import { usingEmulator } from './emu';
import { isPractice } from './practice';
import { isNoise, isPermission } from './opsRules';

const seen = new Set<string>();
let sent = 0;

export function reportClientError(kind: 'crash' | 'error', error: unknown): void {
  try {
    if (typeof window === 'undefined' || window.location.hostname === 'localhost' || isDemo() || isPractice() || usingEmulator) return;
    const e = error as { message?: unknown; code?: unknown; stack?: unknown; digest?: unknown } | null;
    const msg = `${e?.code ? `[${String(e.code)}] ` : ''}${String(e?.message ?? error ?? '')}`.slice(0, 300);
    if (!msg.trim() || isNoise(msg) || navigator.onLine === false) return;
    const where = window.location.pathname, key = `${kind}|${where}|${msg}`;
    if (seen.has(key) || sent >= 8) return;   // 한 번 켠 동안 같은 건 한 번, 모두 여덟 번까지
    seen.add(key); sent++;
    void fetch('/api/client-error', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
      body: JSON.stringify({ kind, msg, where, stack: String(e?.stack ?? '').slice(0, 1500), build: process.env.NEXT_PUBLIC_WEB_SHA }),
    }).catch(() => {});
  } catch { /* 알리다가 또 고장 나면 안 된다 */ }
}

let installed = false;
export function installClientReport(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('error', (ev) => { if (ev.error || ev.message) reportClientError('error', ev.error ?? ev.message); });
  window.addEventListener('unhandledrejection', (ev) => reportClientError('error', ev.reason));
  // 잡아서 기록만 하던 것 중 「규칙에 막힘」은 꼭 안다 — 문을 잠근 뒤 저장이 조용히 안 되는 게 제일 위험하다.
  for (const level of ['error', 'warn'] as const) {
    const print = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      print(...args);
      const hit = args.find((a) => isPermission(a instanceof Error ? `${(a as { code?: string }).code ?? ''} ${a.message}` : typeof a === 'string' ? a : ''));
      if (hit !== undefined) reportClientError('error', hit);
    };
  }
}
