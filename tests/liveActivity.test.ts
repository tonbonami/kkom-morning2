import { describe, expect, it } from 'vitest';
import {
  applyLiveActivitySeen,
  chooseLiveActivityDelivery,
  fitLiveActivityState,
  mergeLiveActivityState,
  shouldEndAirBetterActivity,
} from '../src/lib/liveActivity';

const NOW = 1_800_000_000_000;

describe('Live Activity 확인·자동 종료', () => {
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
