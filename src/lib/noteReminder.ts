// 나만 보는 노트 날짜 알림 계산 — Firebase 없이 시험할 수 있는 순수 함수(사이담 lib/noteReminder.ts 와 같은 규칙, 12/8 이식).
const DAY = 86_400_000;

/** KST 'YYYY-MM-DD' */
export function kstYmd(d: Date): string {
  const k = new Date(d.getTime() + 9 * 3_600_000);
  return `${k.getUTCFullYear()}-${String(k.getUTCMonth() + 1).padStart(2, '0')}-${String(k.getUTCDate()).padStart(2, '0')}`;
}

/** KST 날짜끼리 며칠 차이(to − from). 시각은 버린다. */
export function kstDaysBetween(from: Date, to: Date): number {
  const a = Date.parse(`${kstYmd(from)}T00:00:00+09:00`);
  const b = Date.parse(`${kstYmd(to)}T00:00:00+09:00`);
  return Math.round((b - a) / DAY);
}

/** 'YYYY-MM-DD' 에 n일 더한 KST 날짜 */
export function addYmd(ymd: string, n: number): string {
  return kstYmd(new Date(Date.parse(`${ymd}T12:00:00+09:00`) + n * DAY));
}

const atKstNine = (ymd: string) => new Date(`${ymd}T09:00:00+09:00`);

/** 붙인 날의 D-7 09:00 KST. 이미 가까우면 그 날 전에 남은 다음 09:00만 쓴다. 그 날이 오늘이거나 지났으면 null. */
export function noteRemindAt(ymd: string, now: Date = new Date()): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const today = kstYmd(now);
  if (ymd <= today) return null;

  const planned = new Date(atKstNine(ymd).getTime() - 7 * DAY);
  if (planned.getTime() >= now.getTime()) return planned;

  let next = atKstNine(today);
  if (next.getTime() <= now.getTime()) next = new Date(next.getTime() + DAY);
  // 날짜가 된 뒤 09시는 미리 알림이 아니다. 전날까지 남은 09시만 쓴다.
  return next.getTime() < new Date(`${ymd}T00:00:00+09:00`).getTime() ? next : null;
}
