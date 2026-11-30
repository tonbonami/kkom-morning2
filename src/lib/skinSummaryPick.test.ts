import { describe, it, expect } from 'vitest';
import { pickSummaryDay } from './skinSummaryPick';

const T = '2026-11-30', Y = '2026-11-29';
const talk = (n: number) => ({ msgCount: n, summary: null });
const draft = (n: number) => ({ msgCount: n, summary: { status: 'draft' as const, msgCount: n } });
const applied = (n: number, at = n) => ({ msgCount: n, summary: { status: 'applied' as const, msgCount: at } });

describe('꿀닥터 「상담 정리하기」 단추 날짜(꼼이 11/30 「날짜가 밀린다」)', () => {
  it('오늘 상담이 있으면 어제 정리 안 한 게 있어도 오늘이 먼저', () => {
    expect(pickSummaryDay(T, Y, talk(6), talk(4))).toEqual({ state: 'none', date: T });
  });
  it('오늘 상담이 없으면 어제 정리 안 한 상담', () => {
    expect(pickSummaryDay(T, Y, null, talk(4))).toEqual({ state: 'none', date: Y });
    expect(pickSummaryDay(T, Y, talk(0), draft(4))).toEqual({ state: 'draft', date: Y });
  });
  it('오늘 반영까지 끝났으면 어제 남은 것 → 없으면 오늘 정리 다시 보기', () => {
    expect(pickSummaryDay(T, Y, applied(6), talk(2))).toEqual({ state: 'none', date: Y });
    expect(pickSummaryDay(T, Y, applied(6), applied(3))).toEqual({ state: 'applied', date: T });
  });
  it('반영한 뒤 더 이야기했으면 오늘을 다시 「정리하기」로', () => {
    expect(pickSummaryDay(T, Y, applied(8, 6), null)).toEqual({ state: 'none', date: T });
  });
  it('상담이 없으면 단추 없음', () => {
    expect(pickSummaryDay(T, Y, null, null)).toBeNull();
  });
});
