// APNs 발송 — 네이티브 앱(꼼모닝)에 푸시. Firebase/FCM 없이 node:crypto로 JWT(ES256) 직접 서명 + HTTP/2.
// 토큰은 네이티브 PushBridge가 RTDB pushTokens/{userKey}에 저장(userKey='udaeng'|'kkomi').
// 환경변수(Vercel): APNS_KEY(.p8 PEM 내용), APNS_KEY_ID, APNS_TEAM_ID, APNS_BUNDLE_ID.
import crypto from 'node:crypto';
import http2 from 'node:http2';
import { isQuietHoursKst } from './kst';
import { adminRtdb } from './firebaseAdmin';
import { chooseLiveActivityDelivery, fitLiveActivityState } from './liveActivity';
// 개행 이스케이프 복원 + 앞뒤 잡문자(zsh % 등) 제거 — BEGIN~END PEM 블록만 추출
const APNS_KEY = (() => {
  const raw = (process.env.APNS_KEY || '').replace(/\\n/g, '\n');
  const m = raw.match(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/);
  return m ? m[0] + '\n' : raw;
})();
const KEY_ID = process.env.APNS_KEY_ID || '';
const TEAM_ID = process.env.APNS_TEAM_ID || '';
const BUNDLE = process.env.APNS_BUNDLE_ID || 'com.tonbonami.kkommorning';
// 워치 앱은 독립 번들 = 독립 APNs 토픽. 폰과 별개 토큰(watchTokens/*)로 직접 쏜다.
const WATCH_TOPIC = `${BUNDLE}.watchkitapp`;

// 밤 조용히 받기 — 꼼이만(잠귀 예민). 우댕은 밤에도 소리 그대로.
const quietFor = (userKey: string) => userKey === 'kkomi' && isQuietHoursKst();

// 이름(우댕/꼼이) → 토큰 저장 키(udaeng/kkomi)
export function keyForName(name: string): 'udaeng' | 'kkomi' {
  return name === '우댕' ? 'udaeng' : 'kkomi';
}

// APNs provider JWT — 30분 캐시(50분 한도 안, iat 갱신).
let cachedJwt = '';
let cachedAt = 0;
function apnsJwt(): string {
  const now = Math.floor(Date.now() / 1000);
  if (cachedJwt && now - cachedAt < 30 * 60) return cachedJwt;
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const signingInput = `${b64({ alg: 'ES256', kid: KEY_ID })}.${b64({ iss: TEAM_ID, iat: now })}`;
  const sig = crypto
    .createSign('SHA256')
    .update(signingInput)
    .sign({ key: APNS_KEY, dsaEncoding: 'ieee-p1363' }); // JOSE(R||S) 형식
  cachedJwt = `${signingInput}.${sig.toString('base64url')}`;
  cachedAt = now;
  return cachedJwt;
}

const APNS_TIMEOUT_MS = 8000;

async function postOnce(host: string, token: string, payload: string,
                        headers: Record<string, string>): Promise<{ status: number; body: string }> {
  return new Promise((resolve) => {
    let settled = false;
    const client = http2.connect(`https://${host}`);
    // 답이 영영 안 오면 이 함수를 기다리는 크론·라우트가 시간 초과로 통째로 죽는다 → 8초에 끊는다.
    const timer = setTimeout(() => done({ status: 0, body: 'timeout' }), APNS_TIMEOUT_MS);
    const done = (r: { status: number; body: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (r.status === 0) client.destroy(); else client.close();
      resolve(r);
    };
    client.on('error', () => done({ status: 0, body: 'connect error' }));
    const req = client.request({
      ':method': 'POST',
      ':path': `/3/device/${token}`,
      authorization: `bearer ${apnsJwt()}`,
      'apns-topic': BUNDLE,
      'apns-push-type': 'alert',
      'content-type': 'application/json',
      ...headers,
    });
    let status = 0;
    let data = '';
    req.on('response', (h) => { status = Number(h[':status']) || 0; });
    req.on('data', (d) => { data += d; });
    req.on('end', () => done({ status, body: data }));
    req.on('error', () => done({ status: 0, body: 'request error' }));
    req.write(payload);
    req.end();
  });
}

async function post(host: string, token: string, payload: string,
                    headers: Record<string, string> = {}): Promise<{ status: number; body: string }> {
  const r = await postOnce(host, token, payload, headers);
  // 연결조차 못 한 것만 한 번 더(답을 못 들은 것은 이미 갔을 수 있어 다시 안 보낸다 — 같은 알림 두 번 방지)
  return r.status === 0 && r.body === 'connect error' ? postOnce(host, token, payload, headers) : r;
}

// 커뮤니케이션 알림(상대 아바타+이름) + 답장 액션용 옵션.
//   category: UNNotificationCategory 식별자 → 알림 꾹 누르면 답장 버튼.
//   sender:  보낸 사람 한글 이름(우댕/꼼이) → mutable-content 켜서 NSE가 아바타 입힘.
export interface ApnsOpts {
  category?: string;
  sender?: string;
  threadId?: string;
  sound?: string;
  url?: string;
  /** NSE·앱이 읽을 사용자 정보. aps는 이 값으로 덮을 수 없다. */
  userInfo?: Record<string, unknown>;
  /** sender 없는 알림도 Notification Service Extension을 깨울 때 쓴다. */
  mutableContent?: boolean;
  /** 같은 값의 알림은 잠금화면에서 한 칸으로 겹친다(64바이트까지). */
  collapseId?: string;
}

// userKey('udaeng'|'kkomi')에게 알림 발송. 프로덕션 실패 시 샌드박스 폴백(dev/prod 토큰 환경 불확실성 대응).
/** 이어서 못 닿으면 우댕에게 알린다(opsStore.server.ts) — 서로 부르는 사이라 쓸 때 불러온다 */
async function noteResult(userKey: string, ok: boolean, detail: string): Promise<void> {
  try { await (await import('./opsStore.server')).noteApns(userKey, ok, detail); } catch { /* 기록이 틀려도 알림은 갔다 */ }
}

export async function sendApns(userKey: string, title: string, body: string, opts?: ApnsOpts): Promise<boolean> {
  if (!APNS_KEY || !KEY_ID || !TEAM_ID) return false; // env 없으면 조용히 no-op

  let token: string | null = null;
  try {
    const j = (await adminRtdb()?.ref(`pushTokens/${userKey}`).get())?.val() as { token?: string } | null | undefined;
    token = j?.token || null;
  } catch {
    return false;
  }
  if (!token) { console.warn(`[apns] ${userKey} — 저장된 토큰 없음`); await noteResult(userKey, false, '폰 주소가 없어요'); return false; }

  // 꼼이는 밤(KST 23~07)엔 카톡 조용히 받기처럼 — 소리·진동 없이(sound 키 생략), 화면도 안 켜고(passive) 알림 목록에만.
  const aps: Record<string, unknown> = { alert: { title, body } };
  if (quietFor(userKey)) aps['interruption-level'] = 'passive';
  else aps.sound = opts?.sound || 'default';
  if (opts?.category) aps.category = opts.category;
  if (opts?.threadId) aps['thread-id'] = opts.threadId;
  if (opts?.sender || opts?.mutableContent) aps['mutable-content'] = 1; // NSE 실행 트리거 → 아바타/사진 입힘
  const payloadObj: Record<string, unknown> = { ...(opts?.userInfo ?? {}), aps };
  if (opts?.sender) payloadObj.sender = opts.sender; // NSE가 읽어 아바타 선택
  if (opts?.url) payloadObj.url = opts.url; // 본문을 누르면 새 iOS 앱이 허용된 화면만 연다.
  const payload = JSON.stringify(payloadObj);
  const headers: Record<string, string> = opts?.collapseId ? { 'apns-collapse-id': opts.collapseId } : {};
  const prod = await post('api.push.apple.com', token, payload, headers);
  let res = prod;
  // 프로덕션에서 토큰 환경 불일치면 샌드박스 재시도
  if (prod.status === 400 && prod.body.includes('BadDeviceToken')) {
    res = await post('api.sandbox.push.apple.com', token, payload, headers);
  }
  // 발송 결과 로그 — 없으면 '갔는지 안 갔는지'가 조용히 묻힌다(사이담 제안).
  const detail = (r: { status: number; body: string }) => r.status === 200 ? '200' : `${r.status} ${r.body.slice(0, 60)}`;
  const line = res === prod ? `프로덕션 ${detail(prod)}` : `프로덕션 ${prod.status} → 샌드박스 ${detail(res)}`;
  if (res.status === 200) console.log(`[apns] ${userKey} ✅ ${line}`);
  else console.warn(`[apns] ${userKey} ❌ ${line}`);
  // 만료/무효 토큰 정리
  if (res.status === 410 || (res.status === 400 && res.body.includes('BadDeviceToken'))) {
    try { await adminRtdb()?.ref(`pushTokens/${userKey}`).remove(); } catch {}
  }
  await noteResult(userKey, res.status === 200, line);
  return res.status === 200;
}

/**
 * 소리·배너 없이 앱을 깨우는 위젯 새로고침 푸시.
 * 왜: 낙서 Live Activity 알림은 이미 따로 가므로 같은 내용을 한 번 더 울리지 않는다.
 */
export async function sendApnsBackground(
  userKey: string,
  userInfo: Record<string, unknown>,
): Promise<boolean> {
  if (!APNS_KEY || !KEY_ID || !TEAM_ID) return false;

  let token: string | null = null;
  try {
    const j = (await adminRtdb()?.ref(`pushTokens/${userKey}`).get())?.val() as { token?: string } | null | undefined;
    token = j?.token || null;
  } catch {
    return false;
  }
  if (!token) return false;

  const payload = JSON.stringify({ ...userInfo, aps: { 'content-available': 1 } });
  const headers = { 'apns-push-type': 'background', 'apns-priority': '5' };
  let res = await post('api.push.apple.com', token, payload, headers);
  if (res.status === 400 && res.body.includes('BadDeviceToken')) {
    res = await post('api.sandbox.push.apple.com', token, payload, headers);
  }
  if (res.status === 410 || (res.status === 400 && res.body.includes('BadDeviceToken'))) {
    try { await adminRtdb()?.ref(`pushTokens/${userKey}`).remove(); } catch {}
  }
  return res.status === 200;
}

// 워치 독립 푸시 — watchTokens/{userKey}(워치 앱이 직접 저장) + 워치 번들 토픽.
//   폰이 5m 밖에 있어 블루투스가 끊겨도 워치가 WiFi/셀룰러로 직접 받는다(사용자 요청 C).
//   워치엔 NSE 가 없어 글자(title+body)만 간다. category 를 주면 그 자리에서 답하는 단추가 붙는다(WatchPush.swift,
//   단추를 모르는 옛 워치 앱은 그냥 글자만 보인다). page 는 알림을 눌렀을 때 열 쪽. 폰 sendApns와 병행 호출한다.
export async function sendApnsWatch(userKey: string, title: string, body: string, opts?: { category?: string; page?: 'chat' }): Promise<boolean> {
  if (!APNS_KEY || !KEY_ID || !TEAM_ID) return false;

  let token: string | null = null;
  try {
    const j = (await adminRtdb()?.ref(`watchTokens/${userKey}`).get())?.val() as { token?: string } | null | undefined;
    token = j?.token || null;
  } catch {
    return false;
  }
  if (!token) return false; // 워치 미등록(폰만 있을 수 있음) → 조용히 skip

  // 꼼이 워치도 밤엔 조용히 — 손목 탭(햅틱)도 잠을 깨운다.
  const quiet = quietFor(userKey);
  const payload = JSON.stringify({ aps: {
    alert: { title, body },
    ...(quiet ? { 'interruption-level': 'passive' } : { sound: 'default' }),
    ...(opts?.category ? { category: opts.category } : {}),
  }, ...(opts?.page ? { page: opts.page } : {}) });
  const headers = { 'apns-topic': WATCH_TOPIC };
  let res = await post('api.push.apple.com', token, payload, headers);
  if (res.status === 400 && res.body.includes('BadDeviceToken')) {
    res = await post('api.sandbox.push.apple.com', token, payload, headers);
  }
  if (res.status === 200) console.log(`[apns:watch] ${userKey} ✅`);
  else console.warn(`[apns:watch] ${userKey} ❌ ${res.status} ${res.body.slice(0, 60)}`);
  if (res.status === 410 || (res.status === 400 && res.body.includes('BadDeviceToken'))) {
    try { await adminRtdb()?.ref(`watchTokens/${userKey}`).remove(); } catch {}
  }
  return res.status === 200;
}

export type LiveActivityAlert = { title: string; body: string };

/**
 * 살아 있는 갱신 토큰은 update, 7시간 30분이 지났거나 없으면 push-to-start 토큰을 쓴다.
 * 왜: 끝난 활동의 토큰으로 계속 보내면 APNs 200이어도 잠금화면은 다시 살아나지 않는다.
 */
export async function deliverLiveActivity(
  userKey: string,
  state: Record<string, unknown>,
  opts?: {
    alert?: LiveActivityAlert;
    startAlert?: LiveActivityAlert;
    staleInSec?: number;
    allowStart?: boolean;
    alertSound?: boolean;
    endAtMs?: number;
  },
): Promise<boolean> {
  if (!APNS_KEY || !KEY_ID || !TEAM_ID) return false;
  const root = adminRtdb();
  if (!root) return false;

  type UpdateToken = { token?: string; startedAt?: number };
  type StartToken = { token?: string };
  let update: UpdateToken | null = null;
  let start: StartToken | null = null;
  try {
    const [u, s] = await Promise.all([
      root.ref(`liveActivityTokens/${userKey}`).get(),
      root.ref(`liveActivityStartTokens/${userKey}`).get(),
    ]);
    update = u.val() as UpdateToken | null;
    start = s.val() as StartToken | null;
  } catch {
    return false;
  }

  const nowMs = Date.now();
  // 닫기(end)는 오래된 update 토큰으로도 보낸다 — 7.5시간 지난 칸에 「start」로 닫기를 보낼 수는 없고, 안 닫으면 끝난 미션이 잠금화면에 남는다.
  const mode = opts?.endAtMs && update?.token ? 'update' : chooseLiveActivityDelivery(update, start, nowMs);
  if (mode === 'none') return false;
  if (mode === 'start' && opts?.allowStart === false) return false;

  // 같은 주인에게 원격 시작은 60초에 한 번만. update는 막지 않는다.
  if (mode === 'start') {
    const metaRef = root.ref(`pushMeta/${userKey}/lastLAStart`);
    try {
      const tx = await metaRef.transaction((last) =>
        typeof last === 'number' && nowMs - last < 60 * 1000 ? undefined : nowMs,
      );
      if (!tx.committed) return false;
    } catch {
      return false;
    }
  }

  const fitted = fitLiveActivityState(state);
  const now = Math.floor(nowMs / 1000);
  const event = mode === 'update' && opts?.endAtMs ? 'end' : mode;
  const aps: Record<string, unknown> = {
    timestamp: now,
    event,
    'content-state': fitted.state,
  };
  if (opts?.staleInSec) aps['stale-date'] = now + opts.staleInSec;
  if (opts?.endAtMs) aps['dismissal-date'] = Math.floor(opts.endAtMs / 1000);
  if (mode === 'start') {
    aps['attributes-type'] = 'KkomActivityAttributes';
    aps.attributes = {};
    aps.alert = { ...(opts?.startAlert ?? opts?.alert ?? { title: '꼼모닝', body: '잠금화면에 새 소식이 왔어' }) };
    if (opts?.alertSound !== false) (aps.alert as Record<string, unknown>).sound = 'default';
  } else if (opts?.alert) {
    aps.alert = { ...opts.alert };
    if (opts?.alertSound !== false) (aps.alert as Record<string, unknown>).sound = 'default';
  }

  const token = mode === 'update' ? update?.token : start?.token;
  if (!token) return false;
  const payload = JSON.stringify({ aps });
  const headers: Record<string, string> = {
    'apns-topic': `${BUNDLE}.push-type.liveactivity`,
    'apns-push-type': 'liveactivity',
    'apns-priority': '10',
  };
  let res = await post('api.push.apple.com', token, payload, headers);
  if (res.status === 400 && res.body.includes('BadDeviceToken')) {
    res = await post('api.sandbox.push.apple.com', token, payload, headers);
  }
  if (res.status === 410 || (res.status === 400 && res.body.includes('BadDeviceToken'))) {
    const path = mode === 'update' ? 'liveActivityTokens' : 'liveActivityStartTokens';
    try { await root.ref(`${path}/${userKey}`).remove(); } catch {}
  }
  return res.status === 200;
}
