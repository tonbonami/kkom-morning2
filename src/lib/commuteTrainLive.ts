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

// ─── 갈아탈 열차(출근 갈아타기 첫 칸) ─────────────────────────────────
// 우댕 12/24 「갈아탈 때도 띄워」 — 첫 열차가 집 앞역을 떠나면 칸을 닫지 않고 「갈아탈 열차」로 바꾼다.
//  · 위치는 서울시 「실시간 도착」(갈아타는 역 한 곳)에서 그 노선만 — 노선 역 순서를 몰라도 되게 열차마다 「남은 정거장(ordkey)·지금 역(arvlMsg3)」을 쓴다.
//  · 가는 방향(상행·하행)은 갈아타는 역과 내릴 역 두 곳 목록에 같이 있는 열차로 안다(서버가 그날 한 번 정해 둠).
//  · 역 이름은 설정의 갈아타기 칸(from·to)과 서울시가 준 값뿐 — 코드엔 안 적는다.

/** 서울시 실시간 subwayId — 공개 노선 번호 */
export const SUBWAY_ID: Record<string, string> = {
  '1호선': '1001', '2호선': '1002', '3호선': '1003', '4호선': '1004', '5호선': '1005', '6호선': '1006', '7호선': '1007',
  '8호선': '1008', '9호선': '1009', '경의중앙선': '1063', '공항철도': '1065', '경춘선': '1067', '수인분당선': '1075',
  '신분당선': '1077', '경강선': '1081', '우이신설선': '1092', '서해선': '1093', 'GTX-A': '1032',
};
export const subwayIdOf = (line: string): string | null => SUBWAY_ID[line.replace(/\s/g, '')] ?? null;

/** 실시간 도착 한 줄(갈아타는 역 기준) */
export interface ArrTrain {
  trainNo: string;
  /** 「상행」·「하행」 */
  updn: string;
  /** arvlCd — 0 진입 · 1 도착 · 2 출발 · 3 전역 출발 · 4 전역 진입 · 5 전역 도착 · 99 운행 중 */
  cd: string;
  /** 남은 정거장(ordkey) */
  stops: number | null;
  /** 열차가 지금 있는 역(arvlMsg3) */
  at: string;
  etaSec: number | null;
  ageSec?: number;
  /** 종착역(bstatnNm, 「행」 뺌) */
  dest?: string;
}

/** 역 사이 평균(분) — 서울시가 남은 초를 안 주면 정거장 수로 짐작 */
export const XFER_MIN_PER_STOP = 2.5;

/** 갈아타는 역에 닿기까지(분) */
export function xferEta(t: ArrTrain): number {
  if (t.cd === '1') return 0;
  if (t.cd === '0') return 0.5;
  if (t.etaSec !== null && t.etaSec > 0) return t.etaSec / 60;
  return Math.max(0.5, (t.stops ?? 3) * XFER_MIN_PER_STOP);
}

export interface XferHit { train: ArrTrain; expected: number }

/**
 * 탈 열차 — 지난번 따라가던 열차가 아직 있으면 그것, 아니면 갈아타는 역 도착 짐작이 시간표 출발 4분 전 ~ maxLate 뒤 중 가장 가까운 것.
 * maxLate 는 다음 열차와의 가운데까지(12/24 배포 직후 8:26 열차가 이미 떠난 뒤 다음 열차를 「8:26 → 8:40 늦음」으로 잡을 뻔).
 */
export function pickXfer(
  list: ArrTrain[], updn: string, nowMin: number, legDep: number, prevNo?: string | null, ok?: (t: ArrTrain) => boolean, maxLate = 20,
): XferHit | null {
  let best: XferHit | null = null;
  for (const t of list) {
    if (t.updn !== updn || t.cd === '2' || (ok && !ok(t))) continue;
    const expected = nowMin + xferEta(t);
    if (prevNo && t.trainNo && t.trainNo === prevNo) return { train: t, expected };
    const d = expected - legDep;
    if (d < -4 || d > maxLate) continue;
    if (!best || Math.abs(d) < Math.abs(best.expected - legDep)) best = { train: t, expected };
  }
  return best;
}

/** 열차가 앞으로 설 역 수(갈아타는 역 포함). 0 = 갈아타는 역에 서 있음 */
export function xferStops(t: ArrTrain): number {
  if (t.cd === '1') return 0;
  if (t.cd === '0' || t.cd === '3' || t.cd === '4' || t.cd === '5') return 1;
  return Math.max(1, t.stops ?? 1);
}

/** 띠 — 갈아타는 역이 오른쪽 끝, 열차까지(2~6칸). 이름을 모르는 역은 「·」(칸 그림은 내 역·열차 역 이름만 쓴다) */
export function xferWindow(from: string, hit: XferHit | null, others: ArrTrain[]): { stations: string[]; pos: number | null } {
  const stops = hit ? xferStops(hit.train) : null;
  const n = Math.min(6, Math.max(2, stops ?? 3));
  const stations = Array.from({ length: n + 1 }, () => '·');
  stations[n] = from;
  const put = (t: ArrTrain) => {
    const s = xferStops(t);
    const back = t.cd === '4' || t.cd === '5' || t.cd === '3' ? 1 : s;
    if (back >= 1 && back <= n && t.at && t.at !== from && stations[n - back] === '·') stations[n - back] = t.at;
  };
  if (hit) put(hit.train);
  for (const o of others) put(o);
  if (!hit || stops === null) return { stations, pos: null };
  if (stops > 6) return { stations, pos: -1 };
  const t = hit.train;
  const pos = t.cd === '1' ? n : t.cd === '0' ? n - 0.2 : t.cd === '3' ? n - 0.5 : t.cd === '4' ? n - 1.2 : t.cd === '5' ? n - 1 : n - stops;
  return { stations, pos: Math.round(pos * 100) / 100 };
}

export interface TransferInput {
  who: TrainWho;
  /** xfer = 갈아탈 열차(기본) · home = 퇴근 마지막 집 가는 열차 */
  kind?: 'xfer' | 'home';
  nowMs: number;
  nowMin: number;
  /** 갈아타는 역 */
  from: string;
  /** 탈 열차 시간표 출발(그 역) · 놓치면 다음 */
  legDep: number;
  alt: number | null;
  /** 꼼이가 갈아타는 역에 닿는 짐작(첫 열차가 늦은 만큼 더함) · 내려서 갈아타기까지 */
  arrAt: number;
  gap: number;
  /** 마지막 역 · 도착 짐작 */
  endTo: string;
  endAt: number;
  hit: XferHit | null;
  others: ArrTrain[];
  departed?: boolean;
  untilMs: number;
}

/** 칸 제목 앞 — 꼼이 폰은 「갈아탈 열차」, 우댕 폰은 「꼼이가 갈아탈 열차」 */
export function xferHead(who: TrainWho, kind: 'xfer' | 'home' = 'xfer'): string {
  if (kind === 'home') return who === 'kkomi' ? '집 가는 열차' : '꼼이 집 가는 열차';
  return who === 'kkomi' ? '갈아탈 열차' : '꼼이가 갈아탈 열차';
}

export function buildTransferLive(x: TransferInput): TrainLiveFields {
  const depS = fmtMin(x.legDep);
  const m = x.hit;
  const exp = m ? Math.round(m.expected) : null;
  const late = Boolean(m && !x.departed && exp !== null && exp - Math.floor(x.legDep) >= 2);
  const lateS = late && exp !== null ? `${depS} → ${fmtMin(exp)}` : null;
  const head = xferHead(x.who, x.kind);
  const title = lateS ? `${head} · ${lateS}` : `${head} · ${x.from} ${depS}`;

  const win = xferWindow(x.from, x.departed ? null : m, x.others);
  let big: string;
  let min: number | null = null;
  let stops: number | null = null;
  let pos = win.pos;
  let detail: string | null;
  const at = m && m.train.ageSec !== undefined ? x.nowMs - m.train.ageSec * 1000 : m ? x.nowMs : null;
  const riding = x.nowMin < x.arrAt;
  if (x.departed) {
    big = '열차가 떠났어요';
    stops = 0;
    pos = win.stations.length - 1;
    detail = `${kstHm(x.nowMs)} ${x.from}역 떠남`;
  } else if (!m) {
    big = `${depS} 예정`;
    detail = riding ? `${x.from} 도착 약 ${fmtMin(x.arrAt)}` : '아직 열차 소식 없음';
  } else {
    const t = m.train;
    stops = xferStops(t);
    if (stops === 0) big = '열차가 왔어요';
    else if (t.cd === '0') big = '곧 들어와요';
    else { big = `${stops}정거장 전`; min = Math.max(1, Math.round(xferEta(t))); }
    const hm = at !== null ? `${kstHm(at)} ` : '';
    const name = t.at || x.from;
    if (t.cd === '1') detail = `${x.from}역 도착`;
    else if (t.cd === '0') detail = `${x.from}역 들어오는 중`;
    else if (t.cd === '3') detail = `${hm}${name}역 떠남`;
    else if (t.cd === '4') detail = `${name}역 들어오는 중`;
    else if (t.cd === '5') detail = `${name}역 도착`;
    else detail = `${name}역 부근`;
  }

  // 아래 오른쪽 — 꼼이: 갈아타기 여유(내려서 걷는 시간까지) · 우댕: 마지막 역 도착 짐작
  let note: string | null = null;
  let tone: 'ok' | 'go' = 'ok';
  if (x.departed) note = null;
  else if (x.who === 'kkomi') {
    const comeAt = m ? m.expected : x.legDep;
    const spare = Math.floor(comeAt - (x.arrAt + x.gap) + 1e-6);
    if (spare >= 1) note = `갈아타기 여유 ${spare}분`;
    else { note = x.alt !== null ? `빠듯해요 · 다음 ${fmtMin(x.alt)}` : '빠듯해요'; tone = 'go'; }
  } else note = `${x.endTo} 도착 약 ${fmtMin(x.endAt + Math.max(0, (exp ?? x.legDep) - x.legDep))}`;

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
    trLate: late || null,
    trDep: depS,
    trAt: at,
    trUntil: x.untilMs,
  };
}
