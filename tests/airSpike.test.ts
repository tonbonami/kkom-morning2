import { describe, expect, it } from 'vitest';
import { isAirBetter, isAirSpike } from '../src/lib/airSpike';

describe('미세먼지 급변', () => {
  it('보통·좋음 → 나쁨 이상이면 급변', () => {
    expect(isAirSpike('보통', '나쁨')).toBe(true);
    expect(isAirSpike('좋음', '매우 나쁨')).toBe(true);
    expect(isAirSpike('나쁨', '매우 나쁨')).toBe(true);
  });
  it('그대로거나 좋아지거나 모르면 아님', () => {
    expect(isAirSpike('나쁨', '나쁨')).toBe(false);
    expect(isAirSpike('나쁨', '보통')).toBe(false);
    expect(isAirSpike(undefined, '나쁨')).toBe(false);
    expect(isAirSpike('보통', '정보 없음')).toBe(false);
  });
});

describe('미세먼지 좋아짐', () => {
  it('나쁨 이상에서 보통 이하로 내려오면 좋아짐', () => {
    expect(isAirBetter('나쁨', '보통')).toBe(true);
    expect(isAirBetter('매우 나쁨', '좋음')).toBe(true);
  });
  it('나쁨 안에서만 움직이거나 모르면 아님', () => {
    expect(isAirBetter('매우 나쁨', '나쁨')).toBe(false);
    expect(isAirBetter('보통', '좋음')).toBe(false);
    expect(isAirBetter(undefined, '보통')).toBe(false);
  });
});
