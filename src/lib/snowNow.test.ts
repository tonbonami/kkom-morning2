import { describe, expect, it } from 'vitest';
import { isChristmasSnow, isSnowNowcast, isSnowWeather, saysSnowing } from './snowNow';

const NOW = Date.parse('2026-12-10T09:20:00+09:00');
const slot = (hhmm: string, pty: string) => ({ time: `2026-12-10T${hhmm}:00+09:00`, pty });

describe('지금 눈 오나', () => {
  it('지금 눈·비/눈·눈날림이면 눈', () => {
    for (const pty of ['2', '3', '6', '7']) expect(isSnowWeather({ current: { pty } }, NOW), pty).toBe(true);
  });
  it('비·소나기·없음은 눈 아님', () => {
    for (const pty of ['0', '1', '4', '5']) expect(isSnowWeather({ current: { pty } }, NOW), pty).toBe(false);
  });
  it('한 시간 안 예보에 눈이면 눈', () => {
    expect(isSnowWeather({ current: { pty: '0' }, hourly: [slot('10:00', '3')] }, NOW)).toBe(true);
  });
  it('세 시간 뒤 눈은 아직 아님', () => {
    expect(isSnowWeather({ current: { pty: '0' }, hourly: [slot('12:00', '3')] }, NOW)).toBe(false);
  });
  it('날씨가 없으면 아님', () => {
    expect(isSnowWeather(null, NOW)).toBe(false);
  });
  it('크리스마스(한국 시각 12/24·25)는 늘 눈', () => {
    expect(isChristmasSnow(Date.parse('2026-12-24T00:00:00+09:00'))).toBe(true);
    expect(isChristmasSnow(Date.parse('2026-12-25T23:59:00+09:00'))).toBe(true);
    expect(isChristmasSnow(Date.parse('2026-12-23T23:59:00+09:00'))).toBe(false);
    expect(isChristmasSnow(Date.parse('2026-12-26T00:00:00+09:00'))).toBe(false);
  });
  it('관측: 눈 계열이거나, 비라도 1.5도 이하면 눈', () => {
    expect(isSnowNowcast({ now: { pty: '3', temp: 0 } }, NOW)).toBe(true);
    expect(isSnowNowcast({ now: { pty: '1', temp: 1.2 } }, NOW)).toBe(true);
    expect(isSnowNowcast({ now: { pty: '1', temp: 3.9 } }, NOW)).toBe(false);
    expect(isSnowNowcast({ now: { pty: '0', temp: -3 } }, NOW)).toBe(false);
    expect(isSnowNowcast({ now: { pty: '0', temp: 2 }, next: [{ time: '2026-12-10T10:00:00+09:00', pty: '7', temp: 1 }] }, NOW)).toBe(true);
  });
  it('꼼톡 말: 「눈 와」류는 눈, 눈(얼굴) 이야기는 아님', () => {
    for (const t of ['눈 와', '지금 호평동에 눈 엄청 많이 와', '눈 펑펑 내려', '함박눈', '첫눈이다', '밖에 눈 쌓였어', '눈이다!']) expect(saysSnowing(t), t).toBe(true);
    for (const t of ['눈이 아파', '눈 오른쪽이 부었어', '눈 감아봐', '렌즈 끼니까 눈 따가워', '', '비 와']) expect(saysSnowing(t), t).toBe(false);
  });
});
