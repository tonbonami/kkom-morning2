import { describe, it, expect } from 'vitest';
import { airLevel, airRank, airFamily, isBadAir, isVeryBadAir, maskAdvice, pm25Level, AIR_BANDS } from './airGrade';

describe('미세먼지 WHO 8단계(미세미세와 같은 표)', () => {
  it('초미세 경계 — 25까지 보통, 26부터 나쁨(환경부는 35까지 보통이었다)', () => {
    expect(airLevel(null, 8)).toBe('최고');
    expect(airLevel(null, 9)).toBe('좋음');
    expect(airLevel(null, 16)).toBe('양호');
    expect(airLevel(null, 25)).toBe('보통');
    expect(airLevel(null, 26)).toBe('나쁨');
    expect(airLevel(null, 37)).toBe('나쁨');
    expect(airLevel(null, 38)).toBe('상당히 나쁨');
    expect(airLevel(null, 51)).toBe('매우 나쁨');
    expect(airLevel(null, 76)).toBe('최악');
  });
  it('미세 경계 — 50까지 보통, 51부터 나쁨', () => {
    expect(airLevel(15, null)).toBe('최고');
    expect(airLevel(31, null)).toBe('양호');
    expect(airLevel(50, null)).toBe('보통');
    expect(airLevel(51, null)).toBe('나쁨');
    expect(airLevel(101, null)).toBe('매우 나쁨');
    expect(airLevel(151, null)).toBe('최악');
  });
  it('둘 중 더 나쁜 쪽 · 둘 다 없으면 null', () => {
    expect(airLevel(20, 30)).toBe('나쁨');      // 미세 좋음, 초미세 나쁨
    expect(airLevel(60, 10)).toBe('나쁨');      // 미세 나쁨, 초미세 좋음
    expect(airLevel(null, null)).toBeNull();
    expect(pm25Level(null)).toBe(-1);
  });
  it('나쁨부터 「나쁜 공기」, 매우 나쁨부터 KF94', () => {
    expect(isBadAir('보통')).toBe(false);
    expect(isBadAir('나쁨')).toBe(true);
    expect(isBadAir('상당히 나쁨')).toBe(true);
    expect(isBadAir('정보 없음')).toBe(false);
    expect(isVeryBadAir('상당히 나쁨')).toBe(false);
    expect(isVeryBadAir('최악')).toBe(true);
    expect(maskAdvice('양호')).toBe('마스크 필요 없어요');
    expect(maskAdvice('보통')).toBe('민감하면 마스크 챙겨요');
    expect(maskAdvice('최악')).toBe('KF94 꼭, 밖은 짧게');
  });
  it('색은 4가지 그대로 · 붙은 「매우나쁨」도 읽는다', () => {
    expect(airFamily('최고')).toBe('좋음');
    expect(airFamily('양호')).toBe('보통');
    expect(airFamily('상당히 나쁨')).toBe('나쁨');
    expect(airFamily('최악')).toBe('매우 나쁨');
    expect(airRank('매우나쁨')).toBe(6);
    expect(airFamily('조회 실패')).toBeNull();
  });
  it('그래프 띠가 빈틈없이 이어진다', () => {
    for (const k of ['pm10', 'pm25'] as const) {
      const b = AIR_BANDS[k];
      expect(b).toHaveLength(8);
      for (let i = 1; i < b.length; i++) expect(b[i].from).toBe(b[i - 1].to);
      expect(b[7].to).toBe(Infinity);
    }
  });
});
