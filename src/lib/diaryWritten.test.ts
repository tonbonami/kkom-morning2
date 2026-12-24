import { describe, it, expect } from 'vitest';
import { decideDiaryWritten, diaryWrittenLine, DIARY_WRITTEN_SINCE as S } from './diaryWritten';

const MIN = 60_000, H = 3600_000;
const today = '2026-12-25';
const page = (over: Partial<{ date: string; updatedAt: number; empty: boolean; revision: number }> = {}) =>
  ({ date: today, updatedAt: S + 10 * H, empty: false, revision: 5, ...over });

describe('decideDiaryWritten', () => {
  const now = S + 10 * H + 4 * MIN;   // 마지막으로 고친 지 4분
  it('처음 쓰고 3분 넘게 조용하면 알린다', () => {
    expect(decideDiaryWritten(page(), null, now, today)).toBe('first');
  });
  it('아직 쓰는 중(3분 안)이면 기다린다', () => {
    expect(decideDiaryWritten(page(), null, S + 10 * H + 2 * MIN, today)).toBeNull();
  });
  it('빈 장·켜기 전에 쓴 장·너무 오래된 장은 안 알린다', () => {
    expect(decideDiaryWritten(page({ empty: true }), null, now, today)).toBeNull();
    expect(decideDiaryWritten(page({ updatedAt: S - MIN }), null, S + 5 * MIN, today)).toBeNull();
    expect(decideDiaryWritten(page(), null, S + 10 * H + 7 * H, today)).toBeNull();
  });
  it('지난주 장을 고친 건 안 알리고, 어제·그제·내일 장은 알린다', () => {
    expect(decideDiaryWritten(page({ date: '2026-12-18' }), null, now, today)).toBeNull();
    expect(decideDiaryWritten(page({ date: '2026-12-24' }), null, now, today)).toBe('first');
    expect(decideDiaryWritten(page({ date: '2026-12-23' }), null, now, today)).toBe('first');
    expect(decideDiaryWritten(page({ date: '2026-12-26' }), null, now, today)).toBe('first');
    expect(decideDiaryWritten(page({ date: '2026-12-27' }), null, now, today)).toBeNull();
  });
  it('알린 뒤 안 고쳤거나 바로 뒤 손본 건 조용히, 3시간 넘어 또 쓰면 「더 썼어」', () => {
    const seen = { rev: 5, at: S + 9 * H };
    expect(decideDiaryWritten(page(), seen, now, today)).toBeNull();                       // 판 그대로
    expect(decideDiaryWritten(page({ revision: 7 }), seen, now, today)).toBeNull();        // 1시간 뒤 손보기
    expect(decideDiaryWritten(page({ revision: 9, updatedAt: S + 12 * H }), seen, S + 12 * H + 5 * MIN, today)).toBe('more');
  });
});

describe('diaryWrittenLine', () => {
  it('오늘·어제는 말로, 그 밖은 날짜로', () => {
    expect(diaryWrittenLine('first', '2026-12-25', today)).toBe('오늘 일기를 썼어 📔');
    expect(diaryWrittenLine('first', '2026-12-24', today)).toBe('어제 일기를 썼어 📔');
    expect(diaryWrittenLine('more', '2026-12-23', today)).toBe('12월 23일 일기를 더 썼어 📔');
  });
});
