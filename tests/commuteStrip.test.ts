// 꼼TX 띠 — 진짜 열차 위치에서 「내 역으로 오는 열차」 고르기. 역 이름은 공개 노선 순서(GYEONGCHUN_ORDER)의 아무 역(꼼이 역 아님).
import { describe, expect, it } from 'vitest';
import { approachingTrain, minutesToMy, stripWindowFor, type PosTrain } from '../src/lib/commuteStrip';

const t = (at: string, status: 0 | 1 | 2, o: Partial<PosTrain> = {}): PosTrain => ({
  trainNo: `${at}-${status}`, at, status, towardSeoul: true, dest: '청량리', express: false, ...o,
});

describe('approachingTrain', () => {
  it('상행: 내 역 앞(춘천 쪽)에서 가장 가까운 열차', () => {
    const list = [t('청평', 1), t('대성리', 2), t('사릉', 1), t('천마산', 0, { towardSeoul: false, dest: '춘천' })];
    expect(approachingTrain(list, '마석', true)?.at).toBe('대성리');
  });
  it('이미 내 역을 떠난 열차·반대 방향은 뺀다', () => {
    expect(approachingTrain([t('마석', 2), t('사릉', 0)], '마석', true)).toBeNull();
    expect(approachingTrain([t('마석', 0)], '마석', true)?.status).toBe(0);
    expect(approachingTrain([t('마석', 1)], '마석', true)?.status).toBe(1);
  });
  it('내 역 전에서 끝나는 열차와 급행은 뺀다(급행은 켜면 넣음)', () => {
    const down = (at: string, dest: string) => t(at, 1, { towardSeoul: false, dest });
    expect(approachingTrain([down('마석', '대성리')], '청평', false)).toBeNull();
    expect(approachingTrain([down('마석', '춘천')], '청평', false)?.at).toBe('마석');
    expect(approachingTrain([t('대성리', 1, { express: true })], '마석', true)).toBeNull();
    expect(approachingTrain([t('대성리', 1, { express: true })], '마석', true, true)?.at).toBe('대성리');
  });
  it('노선 밖 종착(광운대 등)은 내 역 너머로 본다', () => {
    expect(approachingTrain([t('대성리', 1, { dest: '광운대' })], '마석', true)?.at).toBe('대성리');
  });
  it('노선에 없는 내 역이면 null', () => {
    expect(approachingTrain([t('대성리', 1)], '없는역', true)).toBeNull();
  });
});

describe('stripWindowFor · minutesToMy', () => {
  it('열차가 가까우면 앞 3역, 멀면 그 역까지 늘리고 6정거장 넘으면 띠 안 띄움', () => {
    const near = stripWindowFor('마석', true, { at: '대성리', status: 1 })!;
    expect(near.stations).toEqual(['상천', '청평', '대성리', '마석', '천마산']);
    expect(near.myIndex).toBe(3);
    const far = stripWindowFor('마석', true, { at: '백양리', status: 1 })!; // 6정거장 전
    expect(far.stations[0]).toBe('백양리');
    expect(far.myIndex).toBe(6);
    expect(stripWindowFor('마석', true, { at: '강촌', status: 1 })).toBeNull(); // 7정거장 전
  });
  it('남은 분 = (내 역 − 열차 자리) × 3', () => {
    const w = stripWindowFor('마석', true, { at: '청평', status: 1 })!;
    expect(minutesToMy(w.stations, w.myIndex, { at: '청평', status: 1 })).toBe(6);
    expect(minutesToMy(w.stations, w.myIndex, { at: '마석', status: 1 })).toBe(0);
  });
});
