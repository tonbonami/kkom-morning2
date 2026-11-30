import { describe, it, expect } from 'vitest';
import { morningBrief, eveningBrief, rainToday, hourLabel, briefDataReady, weatherCard, type Slot } from './morningBrief';
import { applyLiveActivitySeen, mergeLiveActivityState } from './liveActivity';

const at = (h: number, o: Partial<Slot> = {}): Slot => ({
  time: `2026-12-01T${String(h).padStart(2, '0')}:00:00+09:00`, temp: 2 + h / 3, sky: '1', pty: '0', precipProb: 0, ...o,
});
const NOW = Date.parse('2026-12-01T07:10:00+09:00');
const EVE = Date.parse('2026-12-01T17:50:00+09:00');

describe('평일 아침 브리핑 글(11/30 「세세하게」)', () => {
  it('맑은 날 — 지금·낮 기온, 미세먼지 수치, 강수확률, 최고 기온 시각', () => {
    const hourly = Array.from({ length: 17 }, (_, i) => at(7 + i, { temp: [3, 4, 5, 8, 10, 12, 14, 16, 16, 15, 13, 12, 12, 11, 11, 10, 10][i], precipProb: i === 14 ? 30 : 0 }));
    const m = morningBrief({ today: { high: 16 }, hourly }, { grade: '좋음', pm10: 20, pm25: 11 }, NOW);
    expect(m.title).toBe('☀️ 호평동 지금 3° · 낮 16°');
    expect(m.body).toBe('미세먼지 좋음🌿  미세 20 · 초미세 11\n비 소식 없어요 · 강수확률 최고 30%\n낮 최고 16°는 오후 2시쯤');
  });

  it('오후 3시부터 비 — 우산, 나쁨이면 마스크', () => {
    const hourly = Array.from({ length: 17 }, (_, i) => {
      const h = 7 + i;
      return at(h, h >= 15 ? { pty: '1', precipProb: 70, sky: '4', temp: 7 } : { precipProb: 10, temp: h < 12 ? 4 : 8 });
    });
    const m = morningBrief({ today: { high: 8 }, hourly }, { grade: '나쁨', pm10: 95, pm25: 40 }, NOW);
    expect(m.title).toBe('🌂 호평동 지금 4° · 낮 8°');
    expect(m.body.split('\n').slice(0, 2)).toEqual(['미세먼지 나쁨😷  미세 95 · 초미세 40 — 마스크 챙겨', '☂️ 오후 3시부터 비 70% — 우산 챙겨']);
  });

  it('최고 기온이 없으면 남은 시간 중 최고로', () => {
    const hourly = [at(7, { temp: 1 }), at(13, { temp: 6 }), at(18, { temp: 3 })];
    expect(morningBrief({ hourly }, { grade: '보통' }, NOW).title).toBe('☀️ 호평동 지금 1° · 낮 6°');
  });

  it('내일 칸은 오늘 비로 세지 않는다', () => {
    const hourly = [at(7), at(23), { ...at(1), time: '2026-12-02T01:00:00+09:00', pty: '1', precipProb: 90 }];
    expect(rainToday(hourly, '2026-12-01')).toBeNull();
  });

  it('눈·시각 이름', () => {
    expect(rainToday([at(9, { pty: '3', precipProb: 60 })], '2026-12-01')).toEqual({ kind: '눈', from: 9, prob: 60 });
    expect(hourLabel(12)).toBe('낮 12시');
    expect(hourLabel(15)).toBe('오후 3시');
    expect(hourLabel(8)).toBe('오전 8시');
  });

  it('미세먼지 정보가 없으면 공기 줄을 뺀다', () => {
    expect(morningBrief({ hourly: [at(7)] }, { grade: '정보 없음' }, NOW).body).toBe('비 소식 없어요 · 강수확률 최고 0%');
  });

  it('보내기 전 확인 — 빈 값이면 다시 받아야 한다', () => {
    expect(briefDataReady({ hourly: [] }, { grade: '조회 실패' }, NOW)).toEqual({ weather: false, air: false });
    expect(briefDataReady({ hourly: [at(7, { temp: null })] }, { grade: '좋음' }, NOW)).toEqual({ weather: false, air: true });
    expect(briefDataReady({ hourly: [at(8)] }, { grade: '보통' }, NOW)).toEqual({ weather: true, air: true });
  });
});

describe('평일 저녁(꼼이, 서울 중구)', () => {
  it('지금 · 밤 기온, 비가 없으면 비 줄 없음', () => {
    const hourly = [at(18, { temp: 6 }), at(20, { temp: 4 }), at(23, { temp: 2 })];
    const m = eveningBrief({ hourly }, { grade: '나쁨', pm10: 90, pm25: 38 }, EVE);
    expect(m.title).toBe('☀️ 서울 중구 지금 6° · 밤 2°');
    expect(m.body).toBe('미세먼지 나쁨😷  미세 90 · 초미세 38 — 퇴근길 마스크 챙겨');
  });

  it('비 오면 비 예보까지', () => {
    const hourly = [at(18, { temp: 6 }), at(19, { temp: 5, pty: '1', precipProb: 80 }), at(22, { temp: 4, pty: '1', precipProb: 60 })];
    const m = eveningBrief({ hourly }, { grade: '보통', pm10: 40, pm25: 18 }, EVE);
    expect(m.title).toBe('🌂 서울 중구 지금 6° · 밤 4°');
    expect(m.body).toBe('미세먼지 보통🌤  미세 40 · 초미세 18\n☂️ 오후 7시부터 비 80% — 우산 챙겨');
  });
});

describe('잠금화면 날씨 칸(우댕 11/30 시안 「이대로 하자」)', () => {
  const sunny = Array.from({ length: 17 }, (_, i) => at(7 + i, { temp: [3, 4, 5, 8, 10, 12, 14, 16, 17, 15, 13, 12, 12, 11, 11, 10, 10][i] }));
  it('맑고 좋음 — 낮 17° · 오후 3시 · 비 소식 없음, 숨 쉬기 좋은 날', () => {
    const c = weatherCard('호평동', { today: { high: 17 }, hourly: sunny }, { grade: '좋음', pm10: 20, pm25: 11 }, NOW, 'morning');
    expect(c.base).toEqual({ temp: 3, skyEmoji: '☀️', rainEmoji: null, airGrade: '좋음', pm10: 20, pm25: 11, airLoc: '호평동' });
    expect(c.wx).toMatchObject({ wxMain: '낮 17°', wxSub: '오후 3시 · 비 소식 없음', wxLoc: '호평동', wxScene: 'clear', wxCaption: '숨 쉬기 좋은 날' });
    expect(c.wx.wxUntil).toBe(NOW + 10 * 3600e3);
  });
  it('오후 비 — 비가 먼저, 아래 줄에 낮 기온, 나쁨이어도 우산', () => {
    const hourly = Array.from({ length: 17 }, (_, i) => { const h = 7 + i; return at(h, h >= 15 ? { pty: '1', precipProb: 70, temp: 7 } : { temp: h < 12 ? 4 : 8 }); });
    const c = weatherCard('호평동', { today: { high: 8 }, hourly }, { grade: '나쁨', pm10: 95, pm25: 40 }, NOW, 'morning');
    expect(c.base.rainEmoji).toBe('☔');
    expect(c.wx).toMatchObject({ wxMain: '오후 3시부터 비 70%', wxSub: '', wxLoc: '호평동 · 낮 8°', wxScene: 'rain', wxCaption: '우산 챙겨' });
  });
  it('미세먼지 나쁨 — 마스크, 공기 정보 없으면 그림 없음', () => {
    expect(weatherCard('호평동', { hourly: sunny }, { grade: '매우 나쁨' }, NOW, 'morning').wx).toMatchObject({ wxScene: 'mask', wxCaption: 'KF94 꼭 챙겨' });
    const none = weatherCard('호평동', { hourly: sunny }, { grade: '정보 없음' }, NOW, 'morning');
    expect(none.base.airGrade).toBeNull();
    expect(none.wx.wxScene).toBeNull();
  });
  it('저녁(서울 중구) — 밤 기온', () => {
    const c = weatherCard('서울 중구', { hourly: [at(18, { temp: 6 }), at(20, { temp: 4 }), at(23, { temp: 2 })] }, { grade: '보통', pm10: 40, pm25: 18 }, EVE, 'evening');
    expect(c.wx).toMatchObject({ wxMain: '밤 2°', wxSub: '비 소식 없음', wxLoc: '서울 중구', wxScene: 'clear', wxCaption: '무난한 하루' });
    expect(c.wx.wxUntil).toBe(EVE + 5 * 3600e3);
  });
  it('기한 지나거나 앱을 열면 날씨 줄을 지운다', () => {
    const wx = { wxMain: '낮 17°', wxSub: '', wxLoc: '호평동', wxScene: 'clear', wxCaption: '숨', wxUntil: NOW + 1000 };
    expect(mergeLiveActivityState({ partnerName: '우댕' }, wx, NOW)).toMatchObject({ wxMain: '낮 17°' });
    expect(mergeLiveActivityState({ partnerName: '우댕' }, wx, NOW + 2000)).toEqual({ partnerName: '우댕' });
    expect(applyLiveActivitySeen(null, { ...wx, giftIds: ['cocoa'] }).extra).toEqual({ giftIds: ['cocoa'] });
  });
});
