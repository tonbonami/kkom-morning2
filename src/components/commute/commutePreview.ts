// 출퇴근 카드 미리보기 값(?commute=…) — 홈 출퇴근 카드와 꼼TX 카드가 같이 쓴다. 가짜 값, Firestore·실시간 안 부름.
import { COMMUTE_DEFAULT, type CommuteSettings, type CommuteTimetable } from '@/lib/commute';

export const PREVIEWS = ['morning', 'evening', 'itx', 'fail', 'setup', 'line', 'table', 'tableitx', 'delay', 'live', 'ride', 'home'] as const;
export type Preview = (typeof PREVIEWS)[number];

// 미리보기 값 — 실제 역 이름(설정에만 있음) 대신 노선 끝쪽 역을 쓴다.
export const PREVIEW_SETTINGS: CommuteSettings = {
  ...COMMUTE_DEFAULT,
  enabled: true, morningTrains: ['07:35', '07:58', '08:21'], driveMin: 10, bufferMin: 5,
  eveningFrom: '17:30', eveningTo: '21:00', homeStation: '마석', eveningStation: '청량리',
};
export const PREVIEW_NOW: Record<Preview, string> = {
  morning: '2026-12-22T07:20:00+09:00', setup: '2026-12-22T07:20:00+09:00', line: '2026-12-22T13:00:00+09:00',
  evening: '2026-12-22T18:10:00+09:00', itx: '2026-12-22T18:10:00+09:00', fail: '2026-12-22T18:10:00+09:00',
  table: '2026-12-22T18:10:00+09:00', tableitx: '2026-12-22T18:20:00+09:00', delay: '2026-12-22T18:10:00+09:00',
  // 「열차가 들어오는 띠」 시연(우댕 12/23 2안) — 아침 역으로 가는 길
  live: '2026-12-22T07:18:00+09:00',
  // 출근 갈아타기(12/23) — 평소 마지막 열차(8:21)를 탄 뒤
  ride: '2026-12-22T08:30:00+09:00',
  // 퇴근 갈아타기(12/23) — 회사에서 나서기 전
  home: '2026-12-22T18:02:00+09:00',
};
// 미리보기 시간표 — 지어낸 값(실제 시간표는 Firestore 에만)
export const PREVIEW_TT: CommuteTimetable = {
  basis: '미리보기 시간표',
  morning: [
    { dep: '07:12:00', arr: '07:40:00' }, { dep: '07:35:00', arr: '08:03:00' }, { dep: '07:58:30', arr: '08:26:30' },
    { dep: '08:21:00', arr: '08:49:00' }, { dep: '08:44:00', arr: '09:12:00' },
  ],
  morningItx: [{ dep: '07:40:00', arr: '08:00:00' }],
  evening: [
    { dep: '18:05:00', arr: '18:31:00' }, { dep: '18:19:00', arr: '18:45:00' }, { dep: '18:33:00', arr: '18:59:00' },
    { dep: '18:47:30', arr: '19:13:30' }, { dep: '19:02:00', arr: '19:28:00' },
    // 밤 「늦은 열차」·자정 넘는 막차 미리보기
    { dep: '22:10:00', arr: '22:36:00' }, { dep: '23:50:00', arr: '00:16:00' },
  ],
  itx: [{ dep: '18:24:00', arr: '18:42:00' }, { dep: '19:24:00', arr: '19:42:00' }],
  // 출근 갈아타기 — 지어낸 길(실제 길은 Firestore 에만)
  morningLegs: [
    { line: '경의중앙선', from: '청량리', to: '왕십리', transferMin: 1,
      runs: [{ dep: '08:51:00', arr: '08:56:00' }, { dep: '09:01:30', arr: '09:06:30' }, { dep: '09:12:00', arr: '09:17:00' }] },
    { line: '2호선', from: '왕십리', to: '시청', runs: [], transferMin: 2, waitMin: 3, rideMin: 11 },
  ],
  eveningLegs: [],
};
// 퇴근 갈아타기 미리보기(?commute=home) — 지어낸 길: 시청 → 왕십리(2호선, 짐작) → 청량리(경의중앙선) → 경춘선
export const PREVIEW_TT_HOME: CommuteTimetable = {
  ...PREVIEW_TT,
  eveningLegs: [
    { line: '2호선', from: '시청', to: '왕십리', runs: [], transferMin: 5, waitMin: 2, rideMin: 10 },
    { line: '경의중앙선', from: '왕십리', to: '청량리', transferMin: 3,
      runs: [{ dep: '18:18:00', arr: '18:24:00' }, { dep: '18:28:00', arr: '18:34:00' }, { dep: '18:39:00', arr: '18:45:00' },
        { dep: '18:50:00', arr: '18:56:00' }, { dep: '19:01:00', arr: '19:07:00' }] },
  ],
  eveningTransferMin: 3,
};
/** 미리보기마다 쓰는 시간표(실시간만 보는 미리보기는 시간표 없음) */
export function previewTtOf(pv: Preview): CommuteTimetable | null {
  if (pv === 'evening' || pv === 'itx') return null;
  return pv === 'home' ? PREVIEW_TT_HOME : PREVIEW_TT;
}

/** 주소의 ?commute= 미리보기 이름(없으면 null). */
export function readCommutePreview(): Preview | null {
  if (typeof window === 'undefined') return null;
  const q = new URLSearchParams(window.location.search).get('commute');
  return (PREVIEWS as readonly string[]).includes(q ?? '') ? (q as Preview) : null;
}

/** 미리보기 시각 — &commuteAt=ISO 가 있으면 그 시각, 없으면 미리보기마다 정한 시각. */
export function previewNowOf(pv: Preview): Date {
  const q = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('commuteAt');
  return q && !Number.isNaN(Date.parse(q)) ? new Date(q) : new Date(PREVIEW_NOW[pv]);
}
