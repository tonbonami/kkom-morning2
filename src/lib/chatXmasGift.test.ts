import { describe, expect, it } from 'vitest';
import { isXmasGreeting, xmasGiftsOpen } from './chatXmasGift';

describe('크리스마스 선물 열기 — 12/22부터 인사말', () => {
  it('인사말이면 선물', () => {
    for (const t of ['크리스마스', '메리크리스마스', '메리 크리스마스', '메리 크리스마스!!', '메리크리스마스~ 🎄', ' 크리스마스 ♡', '크리스마스ㅎㅎ',
      '메리 크리스마스 꼼아', '메리크리스마스 사랑해'])
      expect(isXmasGreeting(t), t).toBe(true);
  });
  it('다른 크리스마스 말은 예전 넷 중 하나', () => {
    for (const t of ['크리스마스에 뭐 해?', '크리스마스 이브', '화이트 크리스마스', '산타 왔다', '루돌프', '메리', '크리스마스?', '곧 크리스마스네'])
      expect(isXmasGreeting(t), t).toBe(false);
  });
  it('12/22 아침 6시(한국)부터 열린다', () => {
    expect(xmasGiftsOpen(new Date('2026-12-22T05:59:00+09:00'))).toBe(false);
    expect(xmasGiftsOpen(new Date('2026-12-22T06:00:00+09:00'))).toBe(true);
    expect(xmasGiftsOpen(new Date('2026-12-25T10:00:00+09:00'))).toBe(true);
  });
});
