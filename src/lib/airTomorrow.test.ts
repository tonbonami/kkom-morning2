import { describe, it, expect } from 'vitest';
import { metroTomorrowLine } from './airTomorrow';

describe('내일 미세먼지 — 수도권 한 줄(피클 검수 #4)', () => {
  it('11/30 실제 문장 — 요약은 보통인데 수도권 자정~오전 나쁨', () => {
    const s = "전 권역이 '좋음'∼'보통'으로 예상됩니다. 다만, 수도권은 자정부터 오전까지, 충청권은 아침부터 낮까지, 광주·전북은 오후부터, 전남은 밤에 '나쁨' 수준일 것으로 예상됩니다.";
    expect(metroTomorrowLine(s)).toBe('수도권 자정~오전 나쁨');
  });
  it('수도권이 끝 조각이라 등급이 같은 조각에 붙어 있어도', () => {
    expect(metroTomorrowLine("전 권역이 '보통'으로 예상됩니다. 다만, 충청권은 오전에, 수도권은 오후부터 '나쁨' 수준일 것으로 예상됩니다.")).toBe('수도권 오후부터 나쁨');
  });
  it('수도권이 없으면 없음', () => {
    expect(metroTomorrowLine("전 권역이 '좋음'∼'보통'으로 예상됩니다. 다만, 충청권은 밤에 '나쁨' 수준일 것으로 예상됩니다.")).toBeNull();
    expect(metroTomorrowLine("전 권역이 '좋음'∼'보통'으로 예상됩니다.")).toBeNull();
    expect(metroTomorrowLine(null)).toBeNull();
  });
  it('매우 나쁨', () => {
    expect(metroTomorrowLine("전 권역이 '나쁨'으로 예상됩니다. 다만, 수도권은 오전에 '매우 나쁨' 수준일 것으로 예상됩니다.")).toBe('수도권 오전 매우 나쁨');
  });
});
