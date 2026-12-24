// 로컬 시험 전용 — 주소에 ?emu=1 을 붙이면 이 탭은 진짜 Firebase 대신 내 맥 안의 에뮬레이터에 붙는다(탭을 닫을 때까지 · 끄기 ?emu=0).
//   localhost 가 아니면 절대 안 켜진다. 켜는 법: scripts/emu.sh (잠금 규칙으로 Firestore·Storage·실시간DB·로그인 넷을 띄움)
//   ⚠️ 데이터만 가짜고 /api 는 진짜 서버 코드라, 그대로 두면 시험 톡이 진짜 폰에 알림으로 간다 → 여기서 /api 쓰기와 sendBeacon 을 통째로 막는다.
export const EMU_PORTS = { firestore: 8686, storage: 9196, database: 9096, auth: 9296 } as const;

export const usingEmulator: boolean = (() => {
  if (typeof window === 'undefined' || window.location.hostname !== 'localhost') return false;
  try {
    const p = new URLSearchParams(window.location.search);
    if (sessionStorage.getItem('kk-demo') === '1' || p.get('demo') === '1') return false;   // 시연 모드가 먼저
    const q = p.get('emu');
    if (q === '1') sessionStorage.setItem('kk-emu', '1');
    if (q === '0') sessionStorage.removeItem('kk-emu');
    return sessionStorage.getItem('kk-emu') === '1';
  } catch { return false; }
})();

// 그림·날씨처럼 읽기만 하고 두 사람 데이터와 상관없는 길만 진짜로 보낸다.
const EMU_API_GET = new Set(['/api/air', '/api/weather', '/api/weather-now', '/api/og-preview', '/api/ig-thumb']);
let installed = false;

export function installEmuRuntime(): void {
  if (installed || !usingEmulator) return;
  installed = true;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    let url: URL;
    try { url = new URL(input instanceof Request ? input.url : String(input), window.location.href); }
    catch { return nativeFetch(input, init); }
    const method = String(init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    if (url.origin === window.location.origin && url.pathname.startsWith('/api/') && !(method === 'GET' && EMU_API_GET.has(url.pathname))) {
      // 읽기는 「서버가 잠깐 안 됨」으로 — 엉뚱한 모양의 성공을 주면 화면이 못 읽는 값을 읽다 죽는다. 쓰기는 보낸 셈 친다.
      return new Response(JSON.stringify(method === 'GET' ? { error: 'emulator' } : { ok: true, success: true, emu: true }), { status: method === 'GET' ? 503 : 200, headers: { 'Content-Type': 'application/json' } });
    }
    return nativeFetch(input, init);
  };
  try { navigator.sendBeacon = () => true; } catch { /* 읽기 전용이면 presence 쪽 확인이 막는다 */ }
}
if (usingEmulator) installEmuRuntime();
