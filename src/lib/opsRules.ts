// 고장 알림의 판단만 모은 곳(저장·보내기는 opsStore.server.ts) — 시험: opsRules.test.ts
//   우댕 2026-12-25: 「1하고 2, 그다음 3」 — 3 = 고장 나면 우댕 폰에 먼저 알리기.
//   원칙: 진짜 고장만, 적게. 잠깐 삐끗한 것으로 깨우지 않는다. 밤(23~08시)엔 모아 뒀다 아침에 한 번.

const MIN = 60_000, HOUR = 60 * MIN;
export const AGAIN_MS = 12 * HOUR;      // 같은 고장은 12시간에 한 번만
export const DAY_CAP = 8;               // 하루 최대(폭주 막기)
export const GRACE_MS = 15 * MIN;       // 정기 작업이 이만큼 늦으면 「안 돌았다」

const kstHour = (ms: number) => new Date(ms + 9 * HOUR).getUTCHours();
export const kstYmd = (ms: number) => new Date(ms + 9 * HOUR).toISOString().slice(0, 10);
export const opsNight = (ms: number) => { const h = kstHour(ms); return h >= 23 || h < 8; };

/** RTDB 자리 이름으로 쓸 수 있게 */
export const opsKey = (s: string) => s.replace(/[^\w가-힣-]+/g, '_').slice(0, 80) || '_';

// ── 정기 작업표(vercel.json, UTC) ──
function field(spec: string, v: number): boolean {
  return spec.split(',').some((part) => {
    const [range, step] = part.split('/');
    const n = step ? Number(step) : 1;
    let lo = 0, hi = Infinity;
    if (range !== '*') { const [a, b] = range.split('-').map(Number); lo = a; hi = b ?? (step ? Infinity : a); }
    return v >= lo && v <= hi && (v - lo) % n === 0;
  });
}
/** now 이전(같은 분 포함) 마지막으로 돌았어야 할 때. 8일 안에 없으면 null. 날짜·달 칸은 * 만 쓴다. */
export function lastDue(schedule: string, now: number): number | null {
  const [m, h, , , dow] = schedule.trim().split(/\s+/);
  let t = Math.floor(now / MIN) * MIN;
  for (let i = 0; i < 8 * 24 * 60; i++, t -= MIN) {
    const d = new Date(t);
    if (field(m, d.getUTCMinutes()) && field(h, d.getUTCHours()) && field(dow, d.getUTCDay())) return t;
  }
  return null;
}
/** 5분보다 자주 도는 것인가 — 한 번 삐끗한 건 다음 차례가 바로 메운다 */
export const isFrequent = (schedule: string) => /^\*(\/[1-5])?$/.test(schedule.trim().split(/\s+/)[0]);

export type CronRec = { at?: number; okAt?: number; ms?: number; fails?: number; err?: string | null };
export function nextCron(prev: CronRec | null, ok: boolean, now: number, ms: number, err: string | null): CronRec {
  return { at: now, ms, okAt: ok ? now : prev?.okAt ?? 0, fails: ok ? 0 : (prev?.fails ?? 0) + 1, err: ok ? null : err };
}
/** 몇 번 이어서 실패하면 알리나 */
export const failLimit = (schedule: string) => (isFrequent(schedule) ? 3 : 1);

/** 제때 안 돈 작업들. since = 지켜보기 시작한 때(그 전 것은 모른다) */
export function missedCrons(
  crons: { name: string; schedule: string }[], recs: Record<string, CronRec | null | undefined>, since: number, now: number,
): { name: string; due: number }[] {
  return crons.flatMap(({ name, schedule }) => {
    const due = lastDue(schedule, now - GRACE_MS);
    if (due == null || due <= since) return [];
    return (recs[name]?.at ?? 0) < due ? [{ name, due }] : [];
  });
}

// ── 같은 고장을 몇 번이고 울리지 않게 ──
export type AlertRec = { title?: string; body?: string; first?: number; last?: number; n?: number; sentAt?: number | null; held?: boolean | null };
export function nextAlert(prev: AlertRec | null, title: string, body: string, now: number): { rec: AlertRec; send: boolean } {
  const due = !prev?.sentAt || now - prev.sentAt >= AGAIN_MS;
  const send = due && !opsNight(now);
  return {
    send,
    rec: {
      title, body, first: prev?.first ?? now, last: now, n: (prev?.n ?? 0) + 1,
      sentAt: send ? now : prev?.sentAt ?? null,
      held: send ? null : due ? true : prev?.held ?? null,
    },
  };
}

/** 짧은 시간에 몇 번 실패했나 — limit 번째에만 true(그 뒤 창이 새로 열릴 때까지 조용) */
export type BurstRec = { from?: number; n?: number };
export function nextBurst(prev: BurstRec | null, now: number, limit: number, windowMs: number): { rec: BurstRec; hit: boolean } {
  const fresh = !prev?.from || now - prev.from > windowMs;
  const n = fresh ? 1 : (prev!.n ?? 0) + 1;
  return { rec: { from: fresh ? now : prev!.from, n }, hit: n === limit };
}

// ── 앱(폰)에서 난 오류 ──
export type ClientKind = 'crash' | 'perm' | 'error';
/** 인터넷이 끊겼거나 고장이 아닌 것 */
export function isNoise(msg: string): boolean {
  return /ResizeObserver|Load failed|Failed to fetch|NetworkError|network connection was lost|Internet connection appears|AbortError|operation was aborted|The operation couldn.t be completed|client is offline|cancelled|^Script error\.?$|play\(\) (request|method)|NotAllowedError/i.test(msg);
}
export const isPermission = (msg: string) => /permission[-_ ]denied|Missing or insufficient permissions|storage\/unauthorized/i.test(msg);
/** 저장하기 전에 — 주소의 뒷부분(열쇠)·긴 숫자는 빼고 짧게 */
export function cleanText(s: unknown, max: number): string {
  return String(s ?? '').replace(/\?[^\s)'"]+/g, '').replace(/eyJ[\w.-]+/g, '<열쇠>').replace(/\d{4,}/g, '#').replace(/\s+/g, ' ').trim().slice(0, max);
}
/** 같은 오류끼리 묶는 이름표 — 줄 번호·파일 이름(배포마다 바뀜)은 뺀다 */
export function clientSig(kind: ClientKind, msg: string, where: string): string {
  const s = `${kind}|${where.replace(/\/[\w-]{12,}/g, '/*')}|${msg.replace(/#|\d+/g, '').slice(0, 120)}`;
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return `${kind}_${h.toString(36)}`;
}
/** 화면이 죽음·문 잠김은 한 번이면, 나머지는 하루 세 번째에 */
export const clientLimit = (kind: ClientKind) => (kind === 'error' ? 3 : 1);
