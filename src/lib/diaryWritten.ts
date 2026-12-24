// 상대가 꼼이어리를 쓰면 알림 — 언제 보낼지 정하는 규칙(서버 크론 /api/notify-diary-written 이 쓴다).
// 우댕 2026-12-24 「상대방이 일기쓰면 알람 안와? 오게 해줘.」
//   자동 저장이 고칠 때마다(1.5초 뒤) 되므로 저장마다 알리면 쏟아진다 → 마지막으로 고친 뒤 몇 분 조용하면 「다 썼다」로 보고 한 번.
//   같은 장을 한참 뒤에 또 쓰면(아침 한 줄, 밤에 더) 「더 썼어」로 한 번 더. 바로 뒤 손보기는 알리지 않는다.
//   글 내용은 알림에 넣지 않는다(잠금화면에 일기 글이 뜨지 않게) — 날짜만.

/** 마지막으로 고친 뒤 이만큼 조용하면 다 쓴 걸로 본다. */
export const DIARY_WRITTEN_QUIET_MS = 3 * 60_000;
/** 같은 장은 이만큼 지난 뒤에 쓴 것만 「더 썼어」로 다시 알린다. */
export const DIARY_WRITTEN_AGAIN_MS = 3 * 3600_000;
/** 크론이 살펴보는 범위(마지막으로 고친 때 기준). */
export const DIARY_WRITTEN_WINDOW_MS = 6 * 3600_000;
/** 이 기능을 켠 때 — 그 전에 마지막으로 고친 장은 알리지 않는다(배포하자마자 옛 장 알림이 가지 않게). */
export const DIARY_WRITTEN_SINCE = Date.parse('2026-12-24T12:30:00+09:00');

export interface WrittenPage { date: string; updatedAt: number; empty: boolean; revision: number }
export interface WrittenSeen { rev: number; at: number }
export type WrittenKind = 'first' | 'more';

const DAY = 86_400_000;
const ymdMs = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`);

/** 알릴지, 알리면 처음(first)인지 더 쓴 것(more)인지. todayKst 는 'YYYY-MM-DD'(한국 날짜). */
export function decideDiaryWritten(p: WrittenPage, seen: WrittenSeen | null, now: number, todayKst: string): WrittenKind | null {
  if (p.empty || !/^\d{4}-\d\d-\d\d$/.test(p.date)) return null;
  if (!Number.isFinite(p.updatedAt) || p.updatedAt < DIARY_WRITTEN_SINCE) return null;
  const quiet = now - p.updatedAt;
  if (quiet < DIARY_WRITTEN_QUIET_MS || quiet > DIARY_WRITTEN_WINDOW_MS) return null;   // 아직 쓰는 중이거나 너무 옛날
  // 그 장의 날짜가 그제~내일일 때만(지난주 장을 고친 건 알리지 않는다)
  const gap = ymdMs(todayKst) - ymdMs(p.date);
  if (!(gap >= -DAY && gap <= 2 * DAY)) return null;
  if (!seen) return 'first';
  if (p.revision <= seen.rev) return null;                                                 // 알린 뒤로 안 고침
  return p.updatedAt - seen.at >= DIARY_WRITTEN_AGAIN_MS ? 'more' : null;                   // 바로 뒤 손보기는 조용히
}

/** 알림 본문 — 「오늘/어제/내일」은 말로, 그 밖은 날짜로. */
export function diaryWrittenLine(kind: WrittenKind, date: string, todayKst: string): string {
  const gap = Math.round((ymdMs(todayKst) - ymdMs(date)) / DAY);
  const [, m, d] = date.split('-').map(Number);
  const day = gap === 0 ? '오늘' : gap === 1 ? '어제' : gap === -1 ? '내일' : `${m}월 ${d}일`;
  return kind === 'first' ? `${day} 일기를 썼어 📔` : `${day} 일기를 더 썼어 📔`;
}
