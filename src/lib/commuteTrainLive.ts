// 꼼TX 잠금화면 열차 칸(Live Activity tr*) — 값만 만드는 순수 계산. 보내기는 lib/commuteTrainLive.server.ts.
//  · 우댕 12/24 「잠금화면에도 실시간 열차 뜨게」 → GPT 회의 → 제미나이 시안 → 우댕 「A안이 제일 나아」(큰 숫자 + 작은 노선 띠).
//  · 듀엣 검수(12/24, 받은함 꼼모닝-잠금화면꼼TX) 반영:
//    - 남은 분 = 역 사이 실제 걸리는 분(GYEONGCHUN_RUN_MIN)의 합. 정거장 × 3분은 멀수록 짧게 틀렸다.
//    - 「n정거장 전」 = 열차가 앞으로 설 역 수(내 역 포함). 역에 서 있을 때와 막 떠났을 때가 같은 숫자.
//    - 「곧 들어와요」는 내 역 진입 신호부터만. 역에 닿으면 「열차가 왔어요」(우댕 폰에서 「도착했어요」는 꼼이 도착으로 읽힘).
//    - 늦으면 맨 위 줄 「꼼TX · 7:35 → 7:38」, 아래 「7:20에 나가요」는 끝까지 남긴다.
//    - 칸은 꼼이가 탈 열차만 따라간다(앞 열차·ITX 를 보고 뛰지 않게). 못 찾으면 「7:35 예정 · 아직 열차 소식 없음」.
//    - 우댕 폰: 「꼼이가 탈 열차가 오고 있어요」, 나갈 시간 경고 없음, 늦으면 「꼼이 폰에도 떠 있어요」.
//  · 역 이름은 설정에서 받은 값을 노선 순서(GYEONGCHUN_ORDER, 공개)에 맞출 뿐 — 코드엔 꼼이 역을 적지 않는다.
import { fmtMin, GYEONGCHUN_DWELL_MIN, GYEONGCHUN_ORDER, GYEONGCHUN_RUN_MIN, runsOf, type CommutePlan, type CommuteTimetable } from './commuteLine';
import type { PosTrain } from './commuteStrip';

export type TrainWho = 'kkomi' | 'udaeng';

/** 칸에 실을 값(KkomActivityAttributes.ContentState 의 tr*) — null 은 지움 */
export interface TrainLiveFields {
  trTitle: string;
  trBig: string;
  trMin: number | null;
  trStops: number | null;
  trStations: string[];
  trMy: number;
  trPos: number | null;
  trDetail: string | null;
  trNote: string | null;
  trTone: 'ok' | 'go';
  trLate: boolean | null;
  trDep: string;
  trAt: number | null;
  trUntil: number;
}
export const TR_KEYS = [
  'trTitle', 'trBig', 'trMin', 'trStops', 'trStations', 'trMy', 'trPos', 'trDetail', 'trNote', 'trTone', 'trLate', 'trDep', 'trAt', 'trUntil',
] as const;
/** 칸에서 열차 줄을 지울 때 쓰는 값(RTDB update 에 null = 지움) */
export const TR_CLEAR: Record<(typeof TR_KEYS)[number], null> = Object.fromEntries(TR_KEYS.map((k) => [k, null])) as Record<(typeof TR_KEYS)[number], null>;

/** 열차가 가는 방향의 노선(왼쪽 → 오른쪽) */
export const lineFor = (towardSeoul: boolean): string[] => (towardSeoul ? [...GYEONGCHUN_ORDER].reverse() : [...GYEONGCHUN_ORDER]);

/** 이웃 역 사이 달리는 분 */
function runBetween(a: string, b: string): number {
  const i = GYEONGCHUN_ORDER.indexOf(a);
  const j = GYEONGCHUN_ORDER.indexOf(b);
  if (i < 0 || j < 0 || Math.abs(i - j) !== 1) return 3;
  return GYEONGCHUN_RUN_MIN[Math.min(i, j)];
}

/** line[from] 을 떠나는 순간부터 line[me] 에 닿을 때까지(사이 역에 서는 시간 포함) */
function fromDepartTo(line: string[], from: number, me: number): number {
  let m = 0;
  for (let k = from; k < me; k++) m += runBetween(line[k], line[k + 1]) + (k + 1 < me ? GYEONGCHUN_DWELL_MIN : 0);
  return m;
}

export interface TrainSpot {
  /** 열차가 지금 있는(서 있는·막 떠난·들어오는) 역 번호 — 전역 출발이면 떠난 앞 역 */
  idx: number;
  /** 앞으로 설 역 수(내 역 포함). 0 = 내 역에 서 있음 */
  stops: number;
  /** 내 역에 닿기까지 남은 분(짐작, 0 이상) */
  eta: number;
  /** 노선 위 자리(역 번호, 소수) — 진입 조금 앞, 도착 역 위, 떠남·전역 출발 두 역 가운데 */
  pos: number;
  /** 내 역에 진입 중(「곧 들어와요」) */
  entering: boolean;
}

/** 열차 하나의 자리·남은 정거장·남은 분 — 내 역을 이미 지났거나 노선 밖이면 null */
export function trainSpot(line: string[], me: number, t: PosTrain): TrainSpot | null {
  const i = line.indexOf(t.at);
  if (i < 0 || me < 0) return null;
  const age = Math.max(0, (t.ageSec ?? 0) / 60);
  if (t.status === 2) {
    if (i >= me) return null;
    return { idx: i, stops: me - i, eta: Math.max(0.5, fromDepartTo(line, i, me) - age), pos: i + 0.5, entering: false };
  }
  if (t.status === 1) {
    if (i > me) return null;
    if (i === me) return { idx: i, stops: 0, eta: 0, pos: i, entering: false };
    return { idx: i, stops: me - i, eta: GYEONGCHUN_DWELL_MIN + fromDepartTo(line, i, me), pos: i, entering: false };
  }
  // 0 진입 · (prevDep) 전역 출발 — 둘 다 at 으로 오는 중
  if (i > me) return null;
  if (t.prevDep && i > 0) {
    return { idx: i - 1, stops: me - i + 1, eta: Math.max(0.5, fromDepartTo(line, i - 1, me) - age), pos: i - 0.5, entering: false };
  }
  if (i === me) return { idx: i, stops: 1, eta: 0.5, pos: i - 0.2, entering: true };
  return { idx: i, stops: me - i + 1, eta: 0.5 + GYEONGCHUN_DWELL_MIN + fromDepartTo(line, i, me), pos: i - 0.2, entering: false };
}

export interface MineHit { train: PosTrain; spot: TrainSpot; expected: number }

/**
 * 꼼이가 탈 열차 고르기 — 내 역에 닿을 짐작 시각이 출발 시각 4분 전 ~ 25분 뒤인 열차 중 시각이 가장 가까운 것.
 * 지난번에 따라가던 열차(prevNo)가 아직 오고 있으면 그것을 계속 따라간다(번호가 바뀌어 남의 열차로 건너뛰지 않게).
 */
export function pickMine(trains: PosTrain[], line: string[], me: number, nowMin: number, dep: number, prevNo?: string | null): MineHit | null {
  let best: MineHit | null = null;
  for (const t of trains) {
    const spot = trainSpot(line, me, t);
    if (!spot) continue;
    const expected = nowMin + spot.eta;
    const d = expected - dep;
    if (prevNo && t.trainNo && t.trainNo === prevNo && d <= 30) return { train: t, spot, expected };
    if (d < -4 || d > 25) continue;
    if (!best || Math.abs(d) < Math.abs(best.expected - dep)) best = { train: t, spot, expected };
  }
  return best;
}

/**
 * 카드 계획(planCommute)의 아침 열차를 시간표 열차(초 포함 출발·ITX 여부)로 — 놓쳐서 바꾼 열차·평소 열차를 다 놓친 뒤의 「다음 열차」는 null.
 * 왜 따로: 계획은 「7:50」(앞 0 없음)으로 주고 시간표 읽기(toMin)는 「07:50」만 알아들어 열차를 못 찾았다(12/24 실서버 점검).
 */
export function planRunFor(plan: CommutePlan, tt: CommuteTimetable | null): { dep: number; itx: boolean } | null {
  if (!tt || plan.kind !== 'morning' || plan.missed) return null;
  const m = plan.target.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const want = Number(m[1]) * 60 + Number(m[2]);
  const runs = [...runsOf(tt.morning).map((x) => ({ dep: x.dep, itx: false })), ...runsOf(tt.morningItx).map((x) => ({ dep: x.dep, itx: true }))];
  return runs.find((x) => Math.floor(x.dep + 1e-6) === want) ?? null;
}

const pad2 = (n: number) => String(n).padStart(2, '0');
/** ms → KST 「7:17」 */
export function kstHm(ms: number): string {
  const d = new Date(ms + 9 * 3600_000);
  return `${d.getUTCHours()}:${pad2(d.getUTCMinutes())}`;
}

export interface TrainLiveInput {
  who: TrainWho;
  nowMs: number;
  /** KST 하루 속 분(초는 소수) */
  nowMin: number;
  /** 탈 열차가 집 앞역을 떠나는 시각(분, 시간표 그대로 초 포함) */
  dep: number;
  /** 나갈 시각(분) — 출발 − (차 + 여유) */
  leaveAt: number;
  /** 놓치면 다음 열차(분) */
  nextDep: number | null;
  home: string;
  towardSeoul: boolean;
  /** 고른 열차(없으면 「예정」) */
  mine: MineHit | null;
  /** 열차가 방금 집 앞역을 떠났다(마지막 1~2분) */
  departed?: boolean;
  /** 칸이 이 시각까지만 그린다 */
  untilMs: number;
}

/** 띠 창 — 내 역이 오른쪽 끝, 앞으로 before 개(열차가 멀면 그 역까지, 최대 6) */
export function trainWindow(line: string[], me: number, trainIdx: number | null): { stations: string[]; first: number } {
  const gap = trainIdx === null ? 3 : me - trainIdx;
  const before = Math.min(6, Math.max(2, gap), me);
  const first = me - before;
  return { stations: line.slice(first, me + 1), first };
}

export function buildTrainLive(x: TrainLiveInput): TrainLiveFields {
  const line = lineFor(x.towardSeoul);
  const me = line.indexOf(x.home);
  const depS = fmtMin(x.dep);
  const leaveS = fmtMin(x.leaveAt);
  const m = x.mine;
  const exp = m ? Math.round(m.expected) : null;
  const late = Boolean(m && !x.departed && exp !== null && exp - Math.floor(x.dep) >= 2);
  const lateS = late && exp !== null ? `${depS} → ${fmtMin(exp)}` : null;
  const waiting = !m && !x.departed;

  const title = x.who === 'kkomi'
    ? (lateS ? `꼼TX · ${lateS}` : `꼼TX · ${depS} 열차`)
    : (lateS ? `꼼이가 탈 열차 · ${lateS}` : waiting ? `꼼이가 탈 ${depS} 열차` : '꼼이가 탈 열차가 오고 있어요');

  const win = trainWindow(line, Math.max(me, 0), m ? m.spot.idx : null);
  let big: string;
  let min: number | null = null;
  let stops: number | null = null;
  let pos: number | null = null;
  let detail: string | null;
  const at = m && m.train.ageSec !== undefined ? x.nowMs - m.train.ageSec * 1000 : m ? x.nowMs : null;
  if (x.departed) {
    big = '열차가 떠났어요';
    stops = 0;
    pos = win.stations.length - 1;
    detail = `${kstHm(x.nowMs)} ${x.home}역 떠남`;
  } else if (!m) {
    big = `${depS} 예정`;
    detail = '아직 열차 소식 없음';
  } else {
    const s = m.spot;
    stops = s.stops;
    if (s.stops === 0) big = '열차가 왔어요';
    else if (s.entering) big = '곧 들어와요';
    else { big = `${s.stops}정거장 전`; min = Math.max(1, Math.round(s.eta)); }
    const rel = s.pos - win.first;
    pos = rel < 0 ? -1 : Math.round(rel * 100) / 100;
    const t = m.train;
    const hm = at !== null ? `${kstHm(at)} ` : '';
    if (t.status === 2) detail = `${hm}${line[s.idx]}역 떠남`;
    else if (t.status === 1) detail = `${hm}${line[s.idx]}역 도착`;
    else if (t.prevDep) detail = `${hm}${line[s.idx]}역 떠남`;
    else detail = `${line[s.idx]}역 들어오는 중`;
  }

  // 아래 오른쪽 — 꼼이: 나갈 시각 → 「지금 나가요」(5분) → 「집이면 다음 7:58」 · 우댕: 할 일 없음을 알게
  let note: string | null = null;
  let tone: 'ok' | 'go' = 'ok';
  const nextS = x.nextDep !== null ? fmtMin(x.nextDep) : null;
  if (x.departed) note = null;
  else if (x.who === 'kkomi') {
    if (x.nowMin < x.leaveAt) note = `${leaveS}에 나가요`;
    else if (x.nowMin < x.leaveAt + 5) { note = '지금 나가요'; tone = 'go'; }
    else note = nextS ? `집이면 다음 ${nextS}` : null;
  } else if (late) note = '꼼이 폰에도 떠 있어요';
  else note = x.nowMin < x.leaveAt ? `꼼이는 ${leaveS}에 나가요` : `꼼이는 ${depS} 열차`;

  return {
    trTitle: title,
    trBig: big,
    trMin: min,
    trStops: stops,
    trStations: win.stations,
    trMy: win.stations.length - 1,
    trPos: pos,
    trDetail: detail,
    trNote: note,
    trTone: tone,
    trLate: late ? true : null,
    trDep: depS,
    trAt: at,
    trUntil: x.untilMs,
  };
}

/** 같은 칸인지(보낼지) 견줄 때 — 시각 값은 빼고 */
export function trainSig(f: TrainLiveFields): string {
  const { trAt: _a, trUntil: _u, ...rest } = f;
  return JSON.stringify(rest);
}
