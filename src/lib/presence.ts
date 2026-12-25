import { db } from './firebase';
import { doc, setDoc, getDocFromServer, onSnapshot, serverTimestamp, Timestamp } from 'firebase/firestore';
import { isPractice } from './practice';
import { isDemo } from './demo';
import { getClientAuth } from './auth';

// presence/{name} 도큐먼트
// - lastSeenAt: 마지막 활동 시각 (서버 시각)
// - active: true 면 '지금 보고 있음', false 면 '닫음/숨김'

export interface Presence {
  lastSeenAt: Date | null;
  active: boolean;
}

// 폰은 30초마다 heartbeat(PresenceHeartbeat) → 두 번 놓쳐도 70초면 '나감'. 워치는 폴링이 느려 90초 그대로.
//   12/9 우댕 「앱을 꺼서 동시접속이 아닌데도 하트가 한참 남아있어」 — 예전엔 60초 heartbeat·90초 판정에 화면 재계산 1분이라 최대 2분 반.
const PHONE_THRESHOLD_MS = 70 * 1000;
const WATCH_THRESHOLD_MS = 90 * 1000;
export const PRESENCE_BEAT_MS = 30 * 1000;

// ── 시계 오차 보정 ──
// 문제: lastSeenAt는 서버 시각인데 Date.now()는 기기 시각 → 기기 시계가 어긋나면
//       '지금 함께 / N분 전'이 전부 틀림(예: 기기가 5분 느리면 항상 '1분 전').
// 해결: 내 presence를 쓴 뒤 서버에서 그 시각을 다시 읽어 (서버-기기) 오차를 재고,
//       모든 상대 시간 계산에 serverNow()를 쓴다.
let clockOffsetMs = 0;
let lastCalibratedAt = 0;

export function serverNow(): number { return Date.now() + clockOffsetMs; }

async function calibrateClock(ref: ReturnType<typeof doc>): Promise<void> {
  if (Date.now() - lastCalibratedAt < 3 * 60_000) return; // 3분마다만 (읽기 절약)
  try {
    const snap = await getDocFromServer(ref);
    const t = (snap.data() as { lastSeenAt?: Timestamp } | undefined)?.lastSeenAt?.toDate?.();
    if (t) { clockOffsetMs = t.getTime() - Date.now(); lastCalibratedAt = Date.now(); }
  } catch { /* 오프라인 등 — 다음 기회에 */ }
}

export async function touchPresence(name: string, active: boolean): Promise<void> {
  if (!name || isPractice()) return; // 연습 모드 — 상대 화면에 '지금 함께'로 안 뜨게
  const ref = doc(db, 'presence', name);
  try {
    // authed = 이 폰이 로그인 열쇠를 들고 있나(docs/lock-runbook.md 의 준비 확인용).
    // 앱은 로그인 확인을 기다리지 않고 먼저 뜬다(AuthGate) → 확인이 끝난 값을 적는다(4초까지만 기다림).
    if (!isDemo()) await Promise.race([getClientAuth().authStateReady(), new Promise((r) => setTimeout(r, 4000))]);
    const authed = isDemo() ? false : !!getClientAuth().currentUser;
    await setDoc(ref, { name, lastSeenAt: serverTimestamp(), active, authed, ...(authed ? { authedAt: serverTimestamp() } : {}) }, { merge: true });
    void calibrateClock(ref); // 대기 안 함(쓰기 지연 방지)
  } catch (e) {
    console.warn('presence touch 실패:', e);
  }
}

export function subscribePresence(
  name: string,
  cb: (p: Presence) => void
): () => void {
  if (!name) {
    cb({ lastSeenAt: null, active: false });
    return () => {};
  }
  return onSnapshot(
    doc(db, 'presence', name),
    (snap) => {
      const d = snap.data() as { lastSeenAt?: Timestamp; active?: boolean } | undefined;
      cb({
        lastSeenAt: d?.lastSeenAt?.toDate?.() ?? null,
        active: !!d?.active,
      });
    },
    () => cb({ lastSeenAt: null, active: false })
  );
}

// '지금 함께'로 칠 수 있는가 — active 플래그 + 최근 활동(폰 70초 이내, 시계보정) 둘 다.
export function isTogetherNow(p: Presence, thresholdMs = PHONE_THRESHOLD_MS): boolean {
  if (!p.active || !p.lastSeenAt) return false;
  return Math.max(0, serverNow() - p.lastSeenAt.getTime()) < thresholdMs;
}

/** 워치 접속(presenceWatch) — 워치는 폴링 간격이 길어 90초로 본다. */
export function isWatchOnlineNow(p: Presence): boolean {
  return isTogetherNow(p, WATCH_THRESHOLD_MS);
}

/** 앱을 내릴 때 '나감'을 한 번 더 — Firestore 쓰기는 앱이 곧바로 멈추거나 꺼지면 못 나가서 상대 화면에 하트가 남았다.
 *  sendBeacon 은 기기가 대신 보내 주므로 앱이 멈춰도 대개 간다. 연습·시연 모드에선 안 보낸다(진짜 기록 금지). */
export function beaconLeave(name: string): void {
  if (!name || isPractice() || isDemo()) return;
  if (name !== '우댕' && name !== '꼼이') return;
  try {
    const body = new Blob([JSON.stringify({ name })], { type: 'application/json' });
    navigator.sendBeacon?.('/api/presence-leave', body);
  } catch { /* 못 보내면 heartbeat 만료로 70초 안에 꺼진다 */ }
}

// 워치 접속 — presenceWatch/{name}. 폰 presence(presence/{name})와 별개.
//   워치는 입력이 제한이라 '워치로 보는 중'으로 구분해, 상대가 '여기 있지만 길게 답장은 못 해'를 알게 한다.
export function subscribeWatchPresence(name: string, cb: (p: Presence) => void): () => void {
  if (!name) { cb({ lastSeenAt: null, active: false }); return () => {}; }
  return onSnapshot(
    doc(db, 'presenceWatch', name),
    (snap) => {
      const d = snap.data() as { lastSeenAt?: Timestamp; active?: boolean } | undefined;
      cb({ lastSeenAt: d?.lastSeenAt?.toDate?.() ?? null, active: !!d?.active });
    },
    () => cb({ lastSeenAt: null, active: false }),
  );
}

// 폰+워치 종합 상태. 폰이 우선(폰 켜져 있으면 '지금 함께'), 폰 꺼졌고 워치만 최근이면 '워치로 보는 중'.
export type PresenceStatus = 'together' | 'watch' | 'away';
export function combinedStatus(phone: Presence, watch: Presence): PresenceStatus {
  if (isTogetherNow(phone)) return 'together';
  if (isTogetherNow(watch)) return 'watch';
  return 'away';
}

// '지금 함께 💚' / '5분 전' 등으로 변환 (serverNow로 시계 오차 보정)
export function formatPresenceRelative(p: Presence): string {
  if (!p.lastSeenAt) return '아직 한 번도';
  if (isTogetherNow(p)) return '지금 함께 💚';

  const diff = Math.max(0, serverNow() - p.lastSeenAt.getTime());
  const min = Math.max(1, Math.floor(diff / 60_000));
  if (min < 60) return `${min}분 전`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour}시간 전`;
  const day = Math.floor(hour / 24);
  if (day === 1) return '어제';
  if (day < 7) return `${day}일 전`;
  const week = Math.floor(day / 7);
  return `${week}주 전`;
}
