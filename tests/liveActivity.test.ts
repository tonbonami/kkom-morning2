import { describe, expect, it } from 'vitest';
import {
  applyLiveActivitySeen,
  chooseLiveActivityDelivery,
  fitLiveActivityState,
  hasNonMissionContent,
  mergeLiveActivityState,
  shouldEndAirBetterActivity,
} from '../src/lib/liveActivity';

const NOW = 1_800_000_000_000;

describe('Live Activity 확인·자동 종료', () => {
  it('꼼TX 열차가 떠 있으면 마지막 미션·공기 회복이 칸을 닫지 않는다', () => {
    const train = { trBig: '3정거장 전', trUntil: NOW + 5 * 60_000 };
    expect(hasNonMissionContent(train, NOW)).toBe(true);
    expect(hasNonMissionContent({ ...train, trUntil: NOW - 1 }, NOW)).toBe(false);
    expect(hasNonMissionContent({ trUntil: null }, NOW)).toBe(false);
    expect(shouldEndAirBetterActivity({ airBetterUntil: NOW + 1000, ...train }, NOW)).toBe(false);
    expect(shouldEndAirBetterActivity({ airBetterUntil: NOW + 1000, wxUntil: NOW + 1 }, NOW)).toBe(false);
  });

  it('봤으면 갱신 토큰·낙서는 지우고 선물은 남긴다', () => {
    expect(applyLiveActivitySeen(
      { token: 'update-token', startedAt: NOW - 1_000 },
      { doodle: '1:x', doodleFrom: '우댕', doodleAt: NOW, giftIds: ['cake'], giftFrom: '우댕', airBetterUntil: NOW + 1_000 },
    )).toEqual({
      token: null,
      extra: { giftIds: ['cake'], giftFrom: '우댕' },
    });
  });

  it('공기 회복만 있으면 끝내고 새 낙서나 선물이 있으면 끝내지 않는다', () => {
    const air = { airBetterUntil: NOW + 30 * 60 * 1000 };
    expect(shouldEndAirBetterActivity(air, NOW)).toBe(true);
    expect(shouldEndAirBetterActivity({ ...air, doodle: '1:x', doodleAt: NOW - 1_000 }, NOW)).toBe(false);
    expect(shouldEndAirBetterActivity({ ...air, giftIds: ['cake'] }, NOW)).toBe(false);
    expect(shouldEndAirBetterActivity({ ...air, doodle: '1:old', doodleAt: NOW - 13 * 60 * 60 * 1000 }, NOW)).toBe(true);
  });
});

describe('Live Activity 전송 선택', () => {
  const now = NOW;
  it('시작 7시간 30분 안의 update 토큰을 우선한다', () => {
    expect(chooseLiveActivityDelivery(
      { token: 'update', startedAt: now - 7 * 60 * 60 * 1000 },
      { token: 'start' }, now,
    )).toBe('update');
  });
  it('오래됐거나 update 시작 시각이 없으면 start 토큰을 쓴다', () => {
    expect(chooseLiveActivityDelivery(
      { token: 'old', startedAt: now - 8 * 60 * 60 * 1000 },
      { token: 'start' }, now,
    )).toBe('start');
    expect(chooseLiveActivityDelivery({ token: 'legacy' }, { token: 'start' }, now)).toBe('start');
  });
  it('쓸 토큰이 하나도 없으면 보내지 않는다', () => {
    expect(chooseLiveActivityDelivery(null, null, now)).toBe('none');
  });
});

describe('Live Activity 상태 합치기와 크기 제한', () => {
  it('extra가 base의 같은 키를 이기고 다른 base 키는 보존한다', () => {
    expect(mergeLiveActivityState(
      { partnerName: '꼼이', online: false },
      { doodle: '1:x', doodleAt: 10_000, online: true },
      20_000,
    )).toEqual({ partnerName: '꼼이', online: true, doodle: '1:x', doodleAt: 10_000 });
  });
  it('12시간 지난 낙서는 합칠 때 버린다', () => {
    expect(mergeLiveActivityState(
      { partnerName: '꼼이' },
      { doodle: '1:old', doodleFrom: '우댕', doodleAt: 1 },
      13 * 60 * 60 * 1000,
    )).toEqual({ partnerName: '꼼이' });
  });
  it('3500바이트를 넘으면 doodle만 빼고 다른 extra는 남긴다', () => {
    const result = fitLiveActivityState({ partnerName: '꼼이', doodle: `1:${'가'.repeat(1800)}`, giftIds: ['cake'] });
    expect(result.droppedDoodle).toBe(true);
    expect(result.state.doodle).toBeUndefined();
    expect(result.state.giftIds).toEqual(['cake']);
    expect(result.bytes).toBeLessThanOrEqual(3500);
  });
});

describe('슈퍼 꿀됑 미션 칸(우댕 폰, 12/15)', () => {
  const msn = { msnLeft: 2, msnDone: 0, msnTitle: '세탁소에 겨울 코트 맡기기', msnDue: '오늘 안에' };
  it('앱을 열어 봐도 미션은 남는다(낙서·날씨만 지움)', () => {
    const r = applyLiveActivitySeen(null, { ...msn, doodle: '1:x', doodleAt: NOW, wxMain: '낮 7°', wxUntil: NOW + 1000 });
    expect(r.extra).toEqual(msn);
  });
  it('공기 회복 30분이 지나도 미션이 있으면 칸을 닫지 않는다', () => {
    expect(shouldEndAirBetterActivity({ airBetterUntil: NOW + 1000 }, NOW)).toBe(true);
    expect(shouldEndAirBetterActivity({ airBetterUntil: NOW + 1000, ...msn }, NOW)).toBe(false);
  });
  it('미션 말고 볼거리가 있나 — 낙서·선물·날씨 칸·공기 회복', () => {
    expect(hasNonMissionContent({ ...msn }, NOW)).toBe(false);
    expect(hasNonMissionContent({ giftIds: ['cake'] }, NOW)).toBe(true);
    expect(hasNonMissionContent({ wxUntil: NOW + 1 }, NOW)).toBe(true);
    expect(hasNonMissionContent({ wxUntil: NOW - 1 }, NOW)).toBe(false);
    expect(hasNonMissionContent({ doodle: '1:x', doodleAt: NOW - 13 * 3600_000 }, NOW)).toBe(false);
  });
  it('다른 칸 갱신(날씨·선물)도 미션 줄을 같이 싣는다', () => {
    const m = mergeLiveActivityState({ partnerName: '꼼이', temp: 3 }, { ...msn, giftIds: ['cake'] }, NOW);
    expect(m).toMatchObject({ ...msn, giftIds: ['cake'] });
  });
});
