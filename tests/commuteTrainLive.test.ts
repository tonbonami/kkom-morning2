// 꼼TX 잠금화면 열차 칸 — 값 계산(lib/commuteTrainLive). 역 이름은 공개 노선 순서(GYEONGCHUN_ORDER)의 아무 역(꼼이 역 아님).
//   집 앞역 = 마석, 서울 쪽(상행)으로 간다 → 노선 왼쪽부터 … 굴봉산 · 가평 · 상천 · 청평 · 대성리 · 마석.
import { describe, expect, it } from 'vitest';
import type { PosTrain } from '../src/lib/commuteStrip';
import {
  buildTrainLive, buildTransferLive, lineFor, pickMine, pickXfer, planRunFor, TR_CLEAR, TR_KEYS, trainSig, trainSpot, trainWindow, xferHead, xferWindow,
  type ArrTrain, type MineHit,
} from '../src/lib/commuteTrainLive';
import { COMMUTE_DEFAULT, planCommute, type CommuteTimetable } from '../src/lib/commuteLine';
import { applyLiveActivitySeen, mergeLiveActivityState } from '../src/lib/liveActivity';

const line = lineFor(true);
const me = line.indexOf('마석');
const t = (at: string, status: 0 | 1 | 2, o: Partial<PosTrain> = {}): PosTrain => ({
  trainNo: `${at}-${status}`, at, status, towardSeoul: true, dest: '청량리', express: false, ...o,
});

describe('trainSpot', () => {
  it('막 떠난 열차 — 남은 정거장은 앞으로 설 역 수(내 역 포함), 분은 역 사이 실제 분의 합', () => {
    // 청평 → 대성리 6분 + 대성리에 30초 + 대성리 → 마석 5.5분
    const s = trainSpot(line, me, t('청평', 2))!;
    expect(s.stops).toBe(2);
    expect(s.eta).toBeCloseTo(12);
    expect(s.entering).toBe(false);
  });
  it('위치를 받은 지 오래면 그만큼 뺀다', () => {
    expect(trainSpot(line, me, t('청평', 2, { ageSec: 60 }))!.eta).toBeCloseTo(11);
  });
  it('전역 출발(prevDep)은 앞 역을 막 떠난 열차와 같은 숫자', () => {
    const a = trainSpot(line, me, t('대성리', 0, { prevDep: true }))!;
    const b = trainSpot(line, me, t('청평', 2))!;
    expect(a.stops).toBe(b.stops);
    expect(a.idx).toBe(b.idx);
  });
  it('내 역 진입이면 「곧 들어와요」, 내 역에 서 있으면 0정거장', () => {
    expect(trainSpot(line, me, t('마석', 0))).toMatchObject({ entering: true, stops: 1 });
    expect(trainSpot(line, me, t('마석', 1))).toMatchObject({ stops: 0, eta: 0 });
  });
  it('내 역을 지났으면 뺀다', () => {
    expect(trainSpot(line, me, t('마석', 2))).toBeNull();
    expect(trainSpot(line, me, t('천마산', 1))).toBeNull();
    expect(trainSpot(line, me, t('없는역', 1))).toBeNull();
  });
});

describe('pickMine — 꼼이가 탈 열차만', () => {
  const dep = 7 * 60 + 35;
  const now = 7 * 60 + 20;
  const before = t('대성리', 2, { trainNo: 'A' });   // 7:25쯤 닿는 앞 열차 — 뛰어가면 안 된다
  const mine = t('가평', 2, { trainNo: 'B' });       // 7:42쯤
  const after = t('굴봉산', 1, { trainNo: 'C' });    // 7:47쯤
  it('출발 시각에 가장 가까운 열차를 고른다(앞 열차는 안 봄)', () => {
    expect(pickMine([before, mine, after], line, me, now, dep)?.train.trainNo).toBe('B');
  });
  it('지난번에 따라가던 열차는 계속 따라간다', () => {
    expect(pickMine([before, mine, after], line, me, now, dep, 'C')?.train.trainNo).toBe('C');
  });
  it('맞는 열차가 없으면 null', () => {
    expect(pickMine([before], line, me, now, dep)).toBeNull();
  });
});

describe('planRunFor — 카드 계획의 열차를 시간표에서 찾기', () => {
  // 지어낸 시간표(초 있는 출발 포함)
  const tt: CommuteTimetable = {
    basis: '', evening: [], itx: [], morningLegs: [], eveningLegs: [],
    morning: [{ dep: '07:20:30', arr: '07:44:30' }, { dep: '07:50:30', arr: '08:14:30' }],
    morningItx: [{ dep: '07:33:00', arr: '07:51:00' }],
  };
  const plan = (target: string, missed?: string) => ({ kind: 'morning' as const, leaveAt: null, target, later: null, missed });
  it('계획은 「7:50」(앞 0 없음)으로 와도 시간표 7:50:30 을 찾는다(12/24 실서버에서 못 찾던 것)', () => {
    expect(planRunFor(plan('7:50'), tt)).toEqual({ dep: 7 * 60 + 50.5, itx: false });
    expect(planRunFor(plan('07:50'), tt)?.dep).toBeCloseTo(470.5);
  });
  it('ITX 열차면 itx', () => {
    expect(planRunFor(plan('7:33'), tt)).toEqual({ dep: 453, itx: true });
  });
  it('평소 열차를 다 놓친 뒤의 「다음 열차」·아침이 아닐 때·시간표에 없는 시각은 null', () => {
    expect(planRunFor(plan('7:50', '7:20'), tt)).toBeNull();
    expect(planRunFor({ kind: 'hidden' }, tt)).toBeNull();
    expect(planRunFor(plan('7:51'), tt)).toBeNull();
    expect(planRunFor(plan('7:50'), null)).toBeNull();
  });
});

describe('trainWindow', () => {
  it('내 역이 오른쪽 끝, 열차가 멀면 그 역까지(최대 6개 앞)', () => {
    const w = trainWindow(line, me, me - 2);
    expect(w.stations[w.stations.length - 1]).toBe('마석');
    expect(w.stations.length).toBe(3);
    expect(trainWindow(line, me, me - 9).stations.length).toBe(7);
    expect(trainWindow(line, me, null).stations.length).toBe(4);
  });
});

describe('buildTrainLive', () => {
  const dep = 7 * 60 + 35;
  const base = { nowMs: Date.UTC(2026, 11, 28, 22, 10), dep, leaveAt: 7 * 60 + 20, nextDep: 7 * 60 + 58, home: '마석', towardSeoul: true, untilMs: 1 };
  const hit = (train: PosTrain, nowMin: number): MineHit => {
    const spot = trainSpot(line, me, train)!;
    return { train, spot, expected: nowMin + spot.eta };
  };

  it('꼼이 폰 — 큰 숫자 「2정거장 전」·남은 분·나갈 시각', () => {
    const nowMin = 7 * 60 + 10;
    const f = buildTrainLive({ ...base, who: 'kkomi', nowMin, mine: hit(t('청평', 2), nowMin) });
    expect(f.trTitle).toBe('꼼TX · 7:35 열차');
    expect(f.trBig).toBe('2정거장 전');
    expect(f.trMin).toBe(12);
    expect(f.trNote).toBe('7:20에 나가요');
    expect(f.trTone).toBe('ok');
    expect(f.trStations[f.trMy]).toBe('마석');
    expect(f.trDetail).toContain('청평역 떠남');
    expect(f.trLate).toBeNull();
  });
  it('나갈 시각부터 5분은 「지금 나가요」, 그 뒤엔 다음 열차', () => {
    const go = buildTrainLive({ ...base, who: 'kkomi', nowMin: 7 * 60 + 21, mine: null });
    expect(go.trNote).toBe('지금 나가요');
    expect(go.trTone).toBe('go');
    expect(buildTrainLive({ ...base, who: 'kkomi', nowMin: 7 * 60 + 26, mine: null }).trNote).toBe('집이면 다음 7:58');
  });
  it('늦으면 맨 위 줄에 「7:35 → 7:39」', () => {
    const nowMin = 7 * 60 + 27;
    const f = buildTrainLive({ ...base, who: 'kkomi', nowMin, mine: hit(t('청평', 2), nowMin) });
    expect(f.trTitle).toBe('꼼TX · 7:35 → 7:39');
    expect(f.trLate).toBe(true);
  });
  it('역에 닿으면 「열차가 왔어요」(「도착했어요」 아님), 진입이면 「곧 들어와요」', () => {
    const nowMin = 7 * 60 + 34;
    expect(buildTrainLive({ ...base, who: 'kkomi', nowMin, mine: hit(t('마석', 1), nowMin) }).trBig).toBe('열차가 왔어요');
    const inn = buildTrainLive({ ...base, who: 'kkomi', nowMin, mine: hit(t('마석', 0), nowMin) });
    expect(inn.trBig).toBe('곧 들어와요');
    expect(inn.trMin).toBeNull();
  });
  it('열차를 못 찾으면 「7:35 예정 · 아직 열차 소식 없음」', () => {
    const f = buildTrainLive({ ...base, who: 'kkomi', nowMin: 7 * 60 + 8, mine: null });
    expect(f.trBig).toBe('7:35 예정');
    expect(f.trDetail).toBe('아직 열차 소식 없음');
    expect(f.trPos).toBeNull();
  });
  it('떠나면 「열차가 떠났어요」, 아래 글은 지운다', () => {
    const f = buildTrainLive({ ...base, who: 'kkomi', nowMin: 7 * 60 + 36, mine: null, departed: true });
    expect(f.trBig).toBe('열차가 떠났어요');
    expect(f.trNote).toBeNull();
  });
  it('우댕 폰 — 「꼼이가 탈 열차」, 나갈 시각 경고 없음', () => {
    const nowMin = 7 * 60 + 10;
    const f = buildTrainLive({ ...base, who: 'udaeng', nowMin, mine: hit(t('청평', 2), nowMin) });
    expect(f.trTitle).toBe('꼼이가 탈 열차가 오고 있어요');
    expect(f.trNote).toBe('꼼이는 7:20에 나가요');
    expect(f.trTone).toBe('ok');
    expect(buildTrainLive({ ...base, who: 'udaeng', nowMin: 7 * 60 + 21, mine: null }).trTone).toBe('ok');
    expect(buildTrainLive({ ...base, who: 'udaeng', nowMin, mine: null }).trTitle).toBe('꼼이가 탈 7:35 열차');
    const late = buildTrainLive({ ...base, who: 'udaeng', nowMin: 7 * 60 + 27, mine: hit(t('청평', 2), 7 * 60 + 27) });
    expect(late.trNote).toBe('꼼이 폰에도 떠 있어요');
  });
  it('보낼지 견줄 때 시각 값은 빼고 본다', () => {
    const nowMin = 7 * 60 + 10;
    const a = buildTrainLive({ ...base, who: 'kkomi', nowMin, mine: hit(t('청평', 2), nowMin) });
    expect(trainSig({ ...a, trAt: 1, trUntil: 2 })).toBe(trainSig(a));
    expect(trainSig({ ...a, trBig: '1정거장 전' })).not.toBe(trainSig(a));
  });
});

describe('잠금화면 상태 합치기', () => {
  const now = 1_000_000;
  const tr = { trTitle: '꼼TX · 7:35 열차', trBig: '2정거장 전', trUntil: now + 60_000 };
  it('시간이 지난 열차 줄은 다른 칸 갱신에 딸려 가지 않는다', () => {
    expect(mergeLiveActivityState({ a: 1 }, tr, now)).toMatchObject(tr);
    const old = mergeLiveActivityState({ a: 1 }, { ...tr, trUntil: now - 1 }, now)!;
    expect(Object.keys(old).filter((k) => k.startsWith('tr'))).toEqual([]);
  });
  it('앱을 열어 봐도 열차 줄은 남는다(열차가 떠날 때까지)', () => {
    expect(applyLiveActivitySeen(null, { ...tr, doodle: 'x' }).extra).toEqual(tr);
  });
  it('지우기 값은 열차 줄 전부를 null 로', () => {
    expect(Object.keys(TR_CLEAR).sort()).toEqual([...TR_KEYS].sort());
    expect(Object.values(TR_CLEAR).every((v) => v === null)).toBe(true);
  });
});

describe('planCommute holdDep — 열차가 아직 집 앞역을 안 떠났으면 갈아타기로 안 넘어감(12/24 3분 늦은 날)', () => {
  // 지어낸 시간표·갈아타기(꼼이 역 아님)
  const tt: CommuteTimetable = {
    basis: '', evening: [], itx: [], morningItx: [], eveningLegs: [],
    morning: [{ dep: '07:12:30', arr: '07:36:30' }, { dep: '07:42:30', arr: '08:06:30' }],
    morningLegs: [{ line: '1호선', from: '청량리', to: '서울역', runs: [{ dep: '08:20:00', arr: '08:32:00' }, { dep: '08:30:00', arr: '08:42:00' }], transferMin: 3 }],
  };
  const s = { ...COMMUTE_DEFAULT, homeStation: '마석', eveningStation: '청량리', morningTrains: ['07:42'] };
  const at = (hm: string) => new Date(`2026-12-28T${hm}:00+09:00`); // 월요일
  it('시간표 분이 지금 분과 같으면 아직 아침 카드', () => {
    expect(planCommute(s, at('07:42'), tt).kind).toBe('morning');
  });
  it('7:44 — 붙들지 않으면 갈아타기, 서버가 아직 안 떠났다고 하면 그 열차 아침 카드', () => {
    expect(planCommute(s, at('07:44'), tt).kind).toBe('ride');
    const held = planCommute(s, at('07:44'), tt, [], 462.5);
    expect(held.kind).toBe('morning');
    expect(held.kind === 'morning' && held.target).toBe('7:42');
  });
});

describe('갈아탈 열차 — pickXfer · xferWindow · buildTransferLive', () => {
  // 지어낸 갈아타는 역·열차(꼼이 역 아님)
  const A = (o: Partial<ArrTrain>): ArrTrain => ({ trainNo: 'K1', updn: '상행', cd: '99', stops: 3, at: '가역', etaSec: null, ...o });
  const now = 8 * 60 + 10;
  const legDep = 8 * 60 + 18;
  it('방향이 같고 시각이 맞는 열차, 따라가던 열차가 있으면 그것', () => {
    const near = A({ trainNo: 'K1', stops: 3 }); // 7.5분 뒤 → 8:17.5
    const other = A({ trainNo: 'K2', updn: '하행', stops: 3 });
    const early = A({ trainNo: 'K0', cd: '1', stops: 0 }); // 지금 서 있음 → 8:10, 8분 이르다
    expect(pickXfer([other, early, near], '상행', now, legDep)?.train.trainNo).toBe('K1');
    expect(pickXfer([other, early, near], '상행', now, legDep, 'K0')?.train.trainNo).toBe('K0');
    expect(pickXfer([A({ cd: '2' })], '상행', now, legDep)).toBeNull();
  });
  it('띠 — 갈아타는 역이 오른쪽 끝, 열차 역 이름, 모르는 역은 「·」', () => {
    const hit = { train: A({ stops: 3, at: '가역' }), expected: now + 7.5 };
    const w = xferWindow('나역', hit, [A({ trainNo: 'K9', cd: '5', stops: 1, at: '다역' })]);
    expect(w.stations).toEqual(['가역', '·', '다역', '나역']);
    expect(w.pos).toBe(0);
    expect(xferWindow('나역', { train: A({ cd: '0', stops: 1 }), expected: now + 0.5 }, []).pos).toBeCloseTo(1.8);
    expect(xferWindow('나역', { train: A({ stops: 9 }), expected: now + 20 }, []).pos).toBe(-1);
  });
  const base = { nowMs: Date.parse('2026-12-28T08:10:00+09:00'), nowMin: now, from: '나역', legDep, alt: legDep + 13, arrAt: now + 2, gap: 4, endTo: '라역', endAt: 8 * 60 + 45, others: [], untilMs: 0 };
  it('꼼이 — 몇 정거장 전 + 갈아타기 여유, 우댕 — 마지막 역 도착', () => {
    const hit = { train: A({ stops: 3 }), expected: now + 7.5 };
    const k = buildTransferLive({ ...base, who: 'kkomi', hit });
    expect(k.trTitle).toBe('갈아탈 열차 · 나역 8:18');
    expect(k.trBig).toBe('3정거장 전');
    expect(k.trMin).toBe(8);
    expect(k.trNote).toBe('갈아타기 여유 1분'); // 8:17.5 − (8:12 + 4분)
    const u = buildTransferLive({ ...base, who: 'udaeng', hit });
    expect(u.trTitle).toBe('꼼이가 갈아탈 열차 · 나역 8:18');
    expect(u.trNote).toBe('라역 도착 약 8:45');
  });
  it('못 찾으면 예정 · 아직 타고 가는 중이면 도착 짐작 · 빠듯하면 다음 열차', () => {
    const k = buildTransferLive({ ...base, who: 'kkomi', hit: null, arrAt: now + 5 });
    expect(k.trBig).toBe('8:18 예정');
    expect(k.trDetail).toBe('나역 도착 약 8:15');
    expect(k.trNote).toBe('빠듯해요 · 다음 8:31');
    expect(k.trTone).toBe('go');
  });
  it('늦으면 제목에 →, 떠나면 「열차가 떠났어요」', () => {
    const late = buildTransferLive({ ...base, who: 'kkomi', hit: { train: A({ stops: 6 }), expected: now + 15 } });
    expect(late.trTitle).toBe('갈아탈 열차 · 8:18 → 8:25');
    expect(late.trLate).toBe(true);
    const gone = buildTransferLive({ ...base, who: 'udaeng', hit: null, departed: true });
    expect(gone.trBig).toBe('열차가 떠났어요');
    expect(gone.trNote).toBeNull();
  });
});

describe('퇴근 집 가는 열차 — 제목·종착 거르기', () => {
  it('제목 앞 — 꼼이·우댕, 갈아탈·집 가는', () => {
    expect(xferHead('kkomi')).toBe('갈아탈 열차');
    expect(xferHead('udaeng')).toBe('꼼이가 갈아탈 열차');
    expect(xferHead('kkomi', 'home')).toBe('집 가는 열차');
    expect(xferHead('udaeng', 'home')).toBe('꼼이 집 가는 열차');
  });
  it('집 앞역 전에 끊기는 열차는 거른다', () => {
    const mk = (trainNo: string, dest: string, stops: number): ArrTrain => ({ trainNo, updn: '하행', cd: '99', stops, at: '가역', etaSec: null, dest });
    const short = mk('S1', '짧은끝', 2); // 가깝지만 일찍 끊김
    const full = mk('F1', '먼끝', 3);
    const ok = (t: ArrTrain) => t.dest !== '짧은끝';
    expect(pickXfer([short, full], '하행', 600, 605, null)?.train.trainNo).toBe('S1');
    expect(pickXfer([short, full], '하행', 600, 605, null, ok)?.train.trainNo).toBe('F1');
  });
});

describe('갈아탈 열차 — 다음 열차를 늦은 열차로 잡지 않기', () => {
  it('maxLate 를 넘는 열차는 안 잡는다', () => {
    const t: ArrTrain = { trainNo: 'N1', updn: '상행', cd: '99', stops: 4, at: '가역', etaSec: null }; // 10분 뒤
    expect(pickXfer([t], '상행', 600, 600, null, undefined, 6.5)).toBeNull();
    expect(pickXfer([t], '상행', 600, 600, null, undefined, 20)?.train.trainNo).toBe('N1');
    expect(pickXfer([t], '상행', 600, 600, 'N1', undefined, 6.5)?.train.trainNo).toBe('N1'); // 따라가던 열차는 그대로
  });
});
