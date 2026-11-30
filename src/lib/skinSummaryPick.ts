// 꿀닥터 상담 화면 「상담 정리하기」 단추가 어느 날 정리를 열지 — 순수 함수(시험 skinSummaryPick.test.ts).
// ⚠️ 2026-11-30 꼼이: 「오늘 상담 정리하기가 안 보이고 11/24 상담 정리하기만 떠서 눌렀는데 오늘 한 말이 아니더라. 다시 보니 11/25.
//    오늘 상담 정리하기로 바꿔 주면 좋겠다. 전부터 있던 문제」 — 예전 규칙이 최근 7일 중 정리 안 한 날을 **오래된 날부터** 하나씩 보여 줘서
//    정리를 몇 번 건너뛰면 오늘 차례가 한참 밀렸다.
// 새 규칙: ① 오늘 상담이 있고 정리 전(또는 반영한 뒤 더 이야기함)이면 **오늘** ② 아니면 어제 정리 안 한 상담(밤에 상담하고 깜빡한 날 —
//   2026-10-22 우댕 「어제 상담이 정리 없이 끝남」의 이유는 지킨다) ③ 오늘 반영까지 끝났으면 「오늘 정리 다시 보기」 ④ 없으면 단추 없음.
//   그제 이전은 단추에 올리지 않는다(지난 상담은 그대로 남아 있다).
export type SumState = 'none' | 'draft' | 'applied';
export type DayRow = { msgCount: number; summary?: { status: 'draft' | 'applied'; msgCount: number } | null } | null;

export function dayState(r: DayRow): SumState | null {
  if (!r || r.msgCount === 0) return null;
  const s = r.summary;
  if (!s) return 'none';
  return s.status === 'applied' && r.msgCount > s.msgCount ? 'none' : s.status;
}

export function pickSummaryDay(today: string, yesterday: string, rToday: DayRow, rYesterday: DayRow): { state: SumState; date: string } | null {
  const st = dayState(rToday);
  if (st && st !== 'applied') return { state: st, date: today };
  const sy = dayState(rYesterday);
  if (sy && sy !== 'applied') return { state: sy, date: yesterday };
  return st ? { state: st, date: today } : null;
}
